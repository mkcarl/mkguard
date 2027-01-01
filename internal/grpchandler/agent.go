package grpchandler

import (
	"context"
	"io"

	"github.com/ClickHouse/clickhouse-go/v2/lib/driver"
	"go.uber.org/zap"
	"golang.zx2c4.com/wireguard/wgctrl/wgtypes"
	"gorm.io/gorm"

	agentv1 "mkguard/gen/go/mkguard/v1"
	"mkguard/internal/agentregistry"
	"mkguard/internal/models"
	"mkguard/internal/peerresolver"
)

type AgentHandler struct {
	agentv1.UnimplementedAgentServiceServer
	Registry *agentregistry.AgentRegistry
	Log      *zap.Logger
	CH       driver.Conn
	Resolver *peerresolver.Resolver
	DB       *gorm.DB
}

func (h *AgentHandler) ReportRawWgStat(
	stream agentv1.AgentService_ReportRawWgStatServer,
) error {
	var rows []models.ChRawWgPeerStat
	var count int32

	for {
		event, err := stream.Recv()
		if err == io.EOF {
			if len(rows) > 0 {
				if err := h.insertBatch(stream.Context(), rows); err != nil {
					h.Log.Error("clickhouse batch insert failed", zap.Error(err))
				}
			}
			return stream.SendAndClose(&agentv1.ReportRawWgStatResponse{AcceptedCount: count})
		}
		if err != nil {
			return err
		}

		ids, err := h.Resolver.Resolve(stream.Context(), event.PeerPublicKey)
		if err != nil {
			h.Log.Warn("skipping unknown peer", zap.String("public_key", event.PeerPublicKey), zap.Error(err))
			continue
		}

		rows = append(rows, models.ChRawWgPeerStat{
			Ts:            event.CollectedAt.AsTime(),
			UserID:        ids.UserID,
			PeerID:        ids.PeerID,
			DeviceID:      ids.DeviceID,
			RxBytes:       uint64(event.RxBytes),
			TxBytes:       uint64(event.TxBytes),
			LastHandshake: event.LatestHandshake.AsTime(),
		})
		count++
	}
}

func (h *AgentHandler) insertBatch(ctx context.Context, rows []models.ChRawWgPeerStat) error {
	batch, err := h.CH.PrepareBatch(ctx, "INSERT INTO raw_wg_peer_stat")
	if err != nil {
		return err
	}
	for _, r := range rows {
		if err := batch.AppendStruct(&r); err != nil {
			return err
		}
	}
	return batch.Send()
}

func (h *AgentHandler) ReportRawDnsQuery(
	ctx context.Context,
	req *agentv1.RawDnsQueryRequest,
) (*agentv1.ReportRawDnsQueryResponse, error) {
	var rows []models.ChRawDnsQuery
	for _, q := range req.Queries {
		ids, err := h.Resolver.ResolveByVpnIP(ctx, q.ClientIp)
		if err != nil {
			h.Log.Warn("skipping unknown dns client", zap.String("client_ip", q.ClientIp), zap.Error(err))
			continue
		}
		rows = append(rows, models.ChRawDnsQuery{
			Ts:              q.Timestamp.AsTime(),
			UserID:          ids.UserID,
			DeviceID:        ids.DeviceID,
			PeerID:          ids.PeerID,
			QueryName:       q.QueryName,
			QueryType:       q.QueryType,
			ResponseCode:    q.ResponseCode,
			QueryDurationMs: q.DurationMs,
		})
	}

	if len(rows) > 0 {
		if err := h.insertDnsBatch(ctx, rows); err != nil {
			h.Log.Error("dns clickhouse batch insert failed", zap.Error(err))
			return &agentv1.ReportRawDnsQueryResponse{Accepted: 0}, err
		}
	}

	return &agentv1.ReportRawDnsQueryResponse{Accepted: int32(len(rows))}, nil
}

func (h *AgentHandler) insertDnsBatch(ctx context.Context, rows []models.ChRawDnsQuery) error {
	batch, err := h.CH.PrepareBatch(ctx, "INSERT INTO raw_dns_queries")
	if err != nil {
		return err
	}
	for _, r := range rows {
		if err := batch.AppendStruct(&r); err != nil {
			return err
		}
	}
	return batch.Send()
}

func (h *AgentHandler) CommandStream(
	stream agentv1.AgentService_CommandStreamServer,
) error {
	// First message is the registration ack: endpoint_id set, command_id empty.
	first, err := stream.Recv()
	if err != nil {
		return err
	}
	endpointID := first.EndpointId
	h.Log.Info("agent connected via CommandStream", zap.Int64("endpoint_id", endpointID))

	pm := newGrpcPeerManager()
	h.Registry.Register(endpointID, pm)
	defer func() {
		pm.Close()
		h.Registry.Deregister(endpointID)
		h.Log.Info("agent disconnected", zap.Int64("endpoint_id", endpointID))
	}()

	// Pump queued commands to the stream.
	go func() {
		for {
			select {
			case cmd, ok := <-pm.CmdCh:
				if !ok {
					return
				}
				if err := stream.Send(cmd); err != nil {
					return
				}
			case <-stream.Context().Done():
				return
			}
		}
	}()

	go h.reconcilePeers(stream.Context(), pm, endpointID, first.CurrentPeers)

	// Route incoming acks back to blocked callers.
	for {
		ack, err := stream.Recv()
		if err != nil {
			return err
		}
		pm.RouteAck(ack)
	}
}

func (h *AgentHandler) reconcilePeers(ctx context.Context, pm *GrpcPeerManager, endpointID int64, wgPeerKeys []string) {
	var dbPeers []models.VpnPeer
	if err := h.DB.WithContext(ctx).Where("vpn_endpoint_id = ?", endpointID).Find(&dbPeers).Error; err != nil {
		h.Log.Error("reconcile: failed to query DB peers", zap.Int64("endpoint_id", endpointID), zap.Error(err))
		return
	}

	wgSet := make(map[string]struct{}, len(wgPeerKeys))
	for _, k := range wgPeerKeys {
		wgSet[k] = struct{}{}
	}
	dbSet := make(map[string]models.VpnPeer, len(dbPeers))
	for _, p := range dbPeers {
		dbSet[p.PublicKey] = p
	}

	// Peers in WG but not in DB → remove (stale).
	for k := range wgSet {
		if _, ok := dbSet[k]; !ok {
			pubKey, err := wgtypes.ParseKey(k)
			if err != nil {
				h.Log.Error("reconcile: invalid WG public key", zap.String("public_key", k), zap.Error(err))
				continue
			}
			if err := pm.RemovePeer(pubKey, "reconcile"); err != nil {
				h.Log.Error("reconcile: RemovePeer failed", zap.String("public_key", k), zap.Error(err))
			} else {
				h.Log.Info("reconcile: removed stale peer", zap.String("public_key", k))
			}
		}
	}

	// Peers in DB but not in WG → add (missing).
	for k, peer := range dbSet {
		if _, ok := wgSet[k]; !ok {
			pubKey, err := wgtypes.ParseKey(peer.PublicKey)
			if err != nil {
				h.Log.Error("reconcile: invalid DB public key", zap.String("public_key", k), zap.Error(err))
				continue
			}
			presharedKey, err := wgtypes.ParseKey(peer.PresharedKey)
			if err != nil {
				h.Log.Error("reconcile: invalid DB preshared key", zap.String("public_key", k), zap.Error(err))
				continue
			}
			if err := pm.AddPeer(pubKey, presharedKey, peer.VpnIP, "reconcile"); err != nil {
				h.Log.Error("reconcile: AddPeer failed", zap.String("public_key", k), zap.Error(err))
			} else {
				h.Log.Info("reconcile: added missing peer", zap.String("public_key", k))
			}
		}
	}
}
