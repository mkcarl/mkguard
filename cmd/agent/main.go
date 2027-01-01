package main

import (
	"bufio"
	"context"
	"fmt"
	"io"
	"net"
	"os"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/docker/docker/api/types/container"
	"github.com/docker/docker/client"
	"github.com/docker/docker/pkg/stdcopy"
	"go.uber.org/zap"
	"golang.zx2c4.com/wireguard/wgctrl/wgtypes"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/protobuf/types/known/timestamppb"

	agentv1 "mkguard/gen/go/mkguard/v1"
	"mkguard/internal/logger"
	"mkguard/internal/tlsconfig"
	"mkguard/internal/wgservice"
)

func main() {
	log := logger.Must(logger.Config{
		Level:   os.Getenv("LOG_LEVEL"),
		Dev:     os.Getenv("APP_ENV") != "production",
		Service: "agent",
		LogFile: os.Getenv("LOG_FILE"),
	})
	defer log.Sync()
	zap.ReplaceGlobals(log)

	endpointIDStr := os.Getenv("ENDPOINT_ID")
	if endpointIDStr == "" {
		log.Fatal("ENDPOINT_ID is required")
	}
	endpointID, err := strconv.ParseInt(endpointIDStr, 10, 64)
	if err != nil {
		log.Fatal("invalid ENDPOINT_ID", zap.Error(err))
	}

	wgIface := os.Getenv("WG_IFACE")
	if wgIface == "" {
		log.Fatal("WG_IFACE is required")
	}

	collectInterval := 60 * time.Second
	if v := os.Getenv("COLLECT_INTERVAL"); v != "" {
		if d, err := time.ParseDuration(v); err == nil {
			collectInterval = d
		}
	}

	wgSvc, err := wgservice.New(wgIface, os.Getenv("WG_SERVER_PUBKEY"), os.Getenv("WG_SERVER_ENDPOINT"))
	if err != nil {
		log.Fatal("failed to create wgservice", zap.Error(err))
	}
	defer wgSvc.Close()

	grpcAddr := os.Getenv("GRPC_ADDR")
	if grpcAddr == "" {
		grpcAddr = "localhost:50051"
	}

	var grpcCreds credentials.TransportCredentials
	if certFile := os.Getenv("GRPC_CERT_FILE"); certFile != "" {
		tlsCfg, err := tlsconfig.Client(certFile, os.Getenv("GRPC_KEY_FILE"), os.Getenv("GRPC_CA_FILE"))
		if err != nil {
			log.Fatal("failed to load gRPC TLS config", zap.Error(err))
		}
		grpcCreds = credentials.NewTLS(tlsCfg)
		log.Info("gRPC mTLS enabled")
	} else {
		grpcCreds = insecure.NewCredentials()
		log.Warn("gRPC running without TLS — set GRPC_CERT_FILE/GRPC_KEY_FILE/GRPC_CA_FILE for mTLS")
	}

	conn, err := grpc.NewClient(grpcAddr, grpc.WithTransportCredentials(grpcCreds))
	if err != nil {
		log.Fatal("failed to connect to API", zap.Error(err))
	}
	defer conn.Close()

	client := agentv1.NewAgentServiceClient(conn)
	ctx := context.Background()

	// CommandStream — long-lived bidirectional stream for peer commands.
	go func() {
		for {
			if err := runCommandStream(ctx, client, wgSvc, endpointID, log); err != nil {
				log.Error("command stream error, reconnecting", zap.Error(err))
			}
			time.Sleep(5 * time.Second)
		}
	}()

	// DNS collector — tails CoreDNS logs and flushes batches via gRPC.
	dc := newDnsCollector(client, log)
	go dc.run(ctx)
	go func() {
		for {
			err := dc.tailer(ctx)
			if ctx.Err() != nil {
				return
			}
			log.Error("dns tailer exited, reconnecting", zap.Error(err))
			time.Sleep(5 * time.Second)
		}
	}()

	// Metrics collector — periodic WireGuard peer stat reporting.
	mc := newMetricsCollector(client, wgSvc, log)
	mc.run(ctx, collectInterval)
}

func runCommandStream(
	ctx context.Context,
	client agentv1.AgentServiceClient,
	wgSvc *wgservice.Service,
	endpointID int64,
	log *zap.Logger,
) error {
	stream, err := client.CommandStream(ctx)
	if err != nil {
		return fmt.Errorf("open stream: %w", err)
	}

	// Collect current WG peers so the API can reconcile state.
	var currentPeerKeys []string
	if wgPeers, err := wgSvc.ListPeers(); err != nil {
		log.Warn("failed to list WG peers for registration", zap.Error(err))
	} else {
		for _, p := range wgPeers {
			currentPeerKeys = append(currentPeerKeys, p.PublicKey.String())
		}
	}

	// Registration message: endpoint_id set, command_id empty.
	if err := stream.Send(&agentv1.CommandAck{
		EndpointId:   endpointID,
		Ok:           true,
		CurrentPeers: currentPeerKeys,
	}); err != nil {
		return fmt.Errorf("send registration: %w", err)
	}
	log.Info("registered with API", zap.Int64("endpoint_id", endpointID), zap.Int("wg_peers", len(currentPeerKeys)))

	for {
		cmd, err := stream.Recv()
		if err != nil {
			return fmt.Errorf("recv command: %w", err)
		}

		ack := &agentv1.CommandAck{CommandId: cmd.CommandId, Ok: true}

		switch p := cmd.Payload.(type) {
		case *agentv1.PeerCommand_AddPeer:
			if execErr := execAddPeer(wgSvc, p.AddPeer); execErr != nil {
				ack.Ok = false
				ack.Error = execErr.Error()
				log.Error("AddPeer failed", zap.String("cmd", cmd.CommandId), zap.String("trace_id", cmd.TraceId), zap.Error(execErr))
			} else {
				log.Info("AddPeer ok", zap.String("cmd", cmd.CommandId), zap.String("trace_id", cmd.TraceId), zap.String("key", p.AddPeer.PublicKey))
			}
		case *agentv1.PeerCommand_RemovePeer:
			if execErr := execRemovePeer(wgSvc, p.RemovePeer); execErr != nil {
				ack.Ok = false
				ack.Error = execErr.Error()
				log.Error("RemovePeer failed", zap.String("cmd", cmd.CommandId), zap.String("trace_id", cmd.TraceId), zap.Error(execErr))
			} else {
				log.Info("RemovePeer ok", zap.String("cmd", cmd.CommandId), zap.String("trace_id", cmd.TraceId), zap.String("key", p.RemovePeer.PublicKey))
			}
		case *agentv1.PeerCommand_Reconcile:
			if execErr := execReconcile(wgSvc, p.Reconcile, log); execErr != nil {
				ack.Ok = false
				ack.Error = execErr.Error()
				log.Error("Reconcile failed", zap.String("cmd", cmd.CommandId), zap.String("trace_id", cmd.TraceId), zap.Error(execErr))
			} else {
				log.Info("Reconcile ok", zap.String("cmd", cmd.CommandId), zap.String("trace_id", cmd.TraceId))
			}
		}

		if err := stream.Send(ack); err != nil {
			return fmt.Errorf("send ack: %w", err)
		}
	}
}

func execAddPeer(wgSvc *wgservice.Service, cmd *agentv1.AddPeerCommand) error {
	pubKey, err := wgtypes.ParseKey(cmd.PublicKey)
	if err != nil {
		return fmt.Errorf("parse public key: %w", err)
	}
	presharedKey, err := wgtypes.ParseKey(cmd.PresharedKey)
	if err != nil {
		return fmt.Errorf("parse preshared key: %w", err)
	}
	_, ipNet, err := net.ParseCIDR(cmd.VpnIp)
	if err != nil {
		return fmt.Errorf("parse vpn_ip %q: %w", cmd.VpnIp, err)
	}
	return wgSvc.AddPeer(pubKey, presharedKey, []net.IPNet{*ipNet})
}

func execRemovePeer(wgSvc *wgservice.Service, cmd *agentv1.RemovePeerCommand) error {
	pubKey, err := wgtypes.ParseKey(cmd.PublicKey)
	if err != nil {
		return fmt.Errorf("parse public key: %w", err)
	}
	return wgSvc.RemovePeer(pubKey)
}

func execReconcile(wgSvc *wgservice.Service, cmd *agentv1.ReconcileCommand, log *zap.Logger) error {
	// Build desired set from command.
	desired := make(map[string]*agentv1.ReconcilePeerEntry, len(cmd.Peers))
	for _, e := range cmd.Peers {
		desired[e.PublicKey] = e
	}

	// Get current WG state.
	current, err := wgSvc.ListPeers()
	if err != nil {
		return fmt.Errorf("list peers: %w", err)
	}
	currentSet := make(map[string]struct{}, len(current))
	for _, p := range current {
		currentSet[p.PublicKey.String()] = struct{}{}
	}

	// Remove peers in WG but not in desired set.
	for _, p := range current {
		key := p.PublicKey.String()
		if _, ok := desired[key]; !ok {
			if err := wgSvc.RemovePeer(p.PublicKey); err != nil {
				log.Error("reconcile: RemovePeer failed", zap.String("key", key), zap.Error(err))
			} else {
				log.Info("reconcile: removed stale peer", zap.String("key", key))
			}
		}
	}

	// Add peers in desired set but not in WG.
	for key, e := range desired {
		if _, ok := currentSet[key]; !ok {
			if err := execAddPeer(wgSvc, &agentv1.AddPeerCommand{
				PublicKey:   e.PublicKey,
				PresharedKey: e.PresharedKey,
				VpnIp:       e.VpnIp,
			}); err != nil {
				log.Error("reconcile: AddPeer failed", zap.String("key", key), zap.Error(err))
			} else {
				log.Info("reconcile: added missing peer", zap.String("key", key))
			}
		}
	}

	return nil
}

type peerSnapshot struct {
	rx int64
	tx int64
}

type metricsCollector struct {
	client agentv1.AgentServiceClient
	wgSvc  *wgservice.Service
	log    *zap.Logger
	prev   map[string]peerSnapshot
}

func newMetricsCollector(client agentv1.AgentServiceClient, wgSvc *wgservice.Service, log *zap.Logger) *metricsCollector {
	return &metricsCollector{
		client: client,
		wgSvc:  wgSvc,
		log:    log,
		prev:   make(map[string]peerSnapshot),
	}
}

func (mc *metricsCollector) run(ctx context.Context, interval time.Duration) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	mc.log.Info("metrics collector started", zap.Duration("interval", interval))
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if err := mc.report(ctx); err != nil {
				mc.log.Error("report stats failed", zap.Error(err))
			}
		}
	}
}

func (mc *metricsCollector) report(ctx context.Context) error {
	peers, err := mc.wgSvc.ListPeers()
	if err != nil {
		return fmt.Errorf("list peers: %w", err)
	}
	if len(peers) == 0 {
		return nil
	}

	stream, err := mc.client.ReportRawWgStat(ctx)
	if err != nil {
		return fmt.Errorf("open stream: %w", err)
	}

	collectedAt := timestamppb.Now()
	sent := 0
	for _, p := range peers {
		key := p.PublicKey.String()
		snap := peerSnapshot{rx: p.ReceiveBytes, tx: p.TransmitBytes}
		last, seen := mc.prev[key]
		mc.prev[key] = snap

		if !seen {
			mc.log.Info("peer baseline recorded", zap.String("peer", key))
			continue
		}

		rxDelta := snap.rx - last.rx
		txDelta := snap.tx - last.tx

		if rxDelta < 0 || txDelta < 0 {
			mc.log.Warn("counter reset detected, skipping interval", zap.String("peer", key))
			continue
		}

		if err := stream.Send(&agentv1.RawWgStatEvent{
			PeerPublicKey:   key,
			RxBytes:         rxDelta,
			TxBytes:         txDelta,
			LatestHandshake: timestamppb.New(p.LastHandshakeTime),
			CollectedAt:     collectedAt,
		}); err != nil {
			return fmt.Errorf("send event: %w", err)
		}
		sent++
	}

	resp, err := stream.CloseAndRecv()
	if err != nil {
		return fmt.Errorf("close stream: %w", err)
	}
	mc.log.Info("stats reported", zap.Int32("accepted", resp.AcceptedCount), zap.Int("sent", sent))
	return nil
}

type dnsCollector struct {
	client        agentv1.AgentServiceClient
	queries       chan *agentv1.DNSQuery
	log           *zap.Logger
	maxBatch      int
	flushInterval time.Duration
	containerName string
	lastSeen      time.Time // updated by tailer; used as Since on reconnect
}

func newDnsCollector(client agentv1.AgentServiceClient, log *zap.Logger) *dnsCollector {
	const maxBatch = 256
	return &dnsCollector{
		client:        client,
		queries:       make(chan *agentv1.DNSQuery, maxBatch),
		log:           log,
		maxBatch:      maxBatch,
		flushInterval: 10 * time.Second,
		containerName: "mkguard-coredns-1",
	}
}

func (dc *dnsCollector) Ingest(query *agentv1.DNSQuery) {
	select {
	case dc.queries <- query: 
	default:
		dc.log.Warn("dns query buffer full, dropping data")
	}
}

func (dc *dnsCollector) run(ctx context.Context) {
	dc.log.Info("dns collector started", zap.Duration("flush_interval", dc.flushInterval), zap.Int("batch_size", dc.maxBatch))
	ticker := time.NewTicker(dc.flushInterval)
	defer ticker.Stop()
	batch := make([]*agentv1.DNSQuery, 0, dc.maxBatch)

	flush := func(reason string) {
		if len(batch) == 0 {
			return
		}
		resp, err := dc.client.ReportRawDnsQuery(ctx, &agentv1.RawDnsQueryRequest{Queries: batch})
		if err != nil {
			dc.log.Error("failed to flush dns queries", zap.Error(err))
		} else {
			dc.log.Info("flushed dns queries", zap.String("reason", reason), zap.Int32("accepted", resp.Accepted), zap.Int("sent", len(batch)))
		}
		batch = batch[:0]
	}

	for {
		select {
		case <- ctx.Done():
			flush("shutdown")
			return
		case q := <- dc.queries:
			batch = append(batch, q)
			if len(batch) == cap(batch) {
				flush("batch_full")
			}
		case <-ticker.C:
			flush("interval")
		}
	}
}

func (dc *dnsCollector) tailer(ctx context.Context) error {
	cli, err := client.NewClientWithOpts(client.FromEnv, client.WithAPIVersionNegotiation())
	if err != nil {
		return fmt.Errorf("docker client: %w", err)
	}
	defer cli.Close()

	since := "0"
	if !dc.lastSeen.IsZero() {
		since = strconv.FormatInt(dc.lastSeen.Unix()+1, 10)
		dc.log.Info("dns tailer reconnecting", zap.String("container", dc.containerName), zap.Time("since", dc.lastSeen))
	} else {
		dc.log.Info("dns tailer starting", zap.String("container", dc.containerName))
	}
	rc, err := cli.ContainerLogs(ctx, dc.containerName, container.LogsOptions{
		ShowStdout: true,
		ShowStderr: true,
		Follow:     true,
		Since:      since,
	})
	if err != nil {
		return fmt.Errorf("container logs: %w", err)
	}
	defer rc.Close()

	pr, pw := io.Pipe()
	go func() {
		stdcopy.StdCopy(pw, io.Discard, rc)
		pw.Close()
	}()

	sc := bufio.NewScanner(pr)
	for sc.Scan() {
		if q := parseDnsLog(sc.Text()); q != nil {
			dc.lastSeen = time.Now()
			dc.Ingest(q)
		}
	}
	return sc.Err()
}

// dnsLogRe matches CoreDNS log plugin output:
// CLIENT:PORT - ID "QTYPE CLASS QNAME PROTO SIZE DO BUFSIZE" RCODE FLAGS RSIZE DURATION
var dnsLogRe = regexp.MustCompile(
	`(\S+):\d+\s+-\s+\d+\s+"(\w+)\s+\w+\s+(\S+)\s+\S+\s+\S+\s+\S+\s+\S+"\s+(\w+)\s+\S+\s+\S+\s+(\S+)$`,
)

func parseDnsLog(line string) *agentv1.DNSQuery {
	m := dnsLogRe.FindStringSubmatch(line)
	if m == nil {
		return nil
	}

	// Strip brackets from IPv6 addresses like [::1].
	clientIP := strings.TrimSuffix(strings.TrimPrefix(m[1], "["), "]")
	queryName := strings.TrimSuffix(m[3], ".") // strip trailing FQDN dot

	var durationMs float64
	if d, err := time.ParseDuration(m[5]); err == nil {
		durationMs = float64(d.Microseconds()) / 1000.0
	}

	return &agentv1.DNSQuery{
		Timestamp:    timestamppb.Now(),
		ClientIp:     clientIP,
		QueryName:    queryName,
		QueryType:    m[2],
		ResponseCode: m[4],
		DurationMs:   durationMs,
	}
}