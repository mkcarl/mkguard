package grpchandler_test

import (
	"context"
	"net"
	"testing"
	"time"

	"go.uber.org/zap"
	"golang.zx2c4.com/wireguard/wgctrl/wgtypes"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"

	agentv1 "mkguard/gen/go/mkguard/v1"
	"mkguard/internal/agentregistry"
	"mkguard/internal/grpchandler"
	"mkguard/internal/peermanager"
)

// startServer spins up a real in-process gRPC server and returns the registry
// and dial address. The server is stopped automatically via t.Cleanup.
func startServer(t *testing.T) (*agentregistry.AgentRegistry, string) {
	t.Helper()
	reg := agentregistry.New()
	handler := &grpchandler.AgentHandler{Registry: reg, Log: zap.NewNop()}

	lis, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen: %v", err)
	}
	srv := grpc.NewServer()
	agentv1.RegisterAgentServiceServer(srv, handler)
	t.Cleanup(srv.Stop)
	go srv.Serve(lis) //nolint:errcheck

	return reg, lis.Addr().String()
}

// dialClient creates a gRPC client connection to addr.
// The connection is closed automatically via t.Cleanup.
func dialClient(t *testing.T, addr string) agentv1.AgentServiceClient {
	t.Helper()
	conn, err := grpc.NewClient(addr, grpc.WithTransportCredentials(insecure.NewCredentials()))
	if err != nil {
		t.Fatalf("dial: %v", err)
	}
	t.Cleanup(func() { conn.Close() })
	return agentv1.NewAgentServiceClient(conn)
}

// waitConnected polls until the registry reports the endpoint as connected.
func waitConnected(t *testing.T, reg *agentregistry.AgentRegistry, endpointID int64) {
	t.Helper()
	deadline := time.Now().Add(200 * time.Millisecond)
	for time.Now().Before(deadline) {
		if reg.IsConnected(endpointID) {
			return
		}
		time.Sleep(time.Millisecond)
	}
	t.Fatal("timed out waiting for agent to register")
}

// waitDisconnected polls until the registry no longer has the endpoint.
func waitDisconnected(t *testing.T, reg *agentregistry.AgentRegistry, endpointID int64) {
	t.Helper()
	deadline := time.Now().Add(200 * time.Millisecond)
	for time.Now().Before(deadline) {
		if !reg.IsConnected(endpointID) {
			return
		}
		time.Sleep(time.Millisecond)
	}
	t.Fatal("timed out waiting for agent to deregister")
}

func TestIntegration_AddPeer_Success(t *testing.T) {
	reg, addr := startServer(t)
	client := dialClient(t, addr)

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	stream, err := client.CommandStream(ctx)
	if err != nil {
		t.Fatalf("CommandStream: %v", err)
	}

	// Register as endpoint 1.
	if err := stream.Send(&agentv1.CommandAck{EndpointId: 1, Ok: true}); err != nil {
		t.Fatalf("send registration: %v", err)
	}
	waitConnected(t, reg, 1)

	key, _ := wgtypes.GenerateKey()
	addDone := make(chan error, 1)
	psk, _ := wgtypes.GenerateKey()
	go func() {
		addDone <- reg.Get(1).AddPeer(key, psk, "10.0.0.2/32", "")
	}()

	// Agent side: receive command, validate, ack.
	cmd, err := stream.Recv()
	if err != nil {
		t.Fatalf("recv command: %v", err)
	}
	ap := cmd.GetAddPeer()
	if ap == nil {
		t.Fatal("expected AddPeerCommand")
	}
	if ap.PublicKey != key.String() {
		t.Errorf("public key: got %s, want %s", ap.PublicKey, key.String())
	}
	if ap.VpnIp != "10.0.0.2/32" {
		t.Errorf("vpn_ip: got %s, want 10.0.0.2/32", ap.VpnIp)
	}
	if err := stream.Send(&agentv1.CommandAck{CommandId: cmd.CommandId, Ok: true}); err != nil {
		t.Fatalf("send ack: %v", err)
	}

	if err := <-addDone; err != nil {
		t.Errorf("AddPeer: %v", err)
	}
}

func TestIntegration_RemovePeer_Success(t *testing.T) {
	reg, addr := startServer(t)
	client := dialClient(t, addr)

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	stream, _ := client.CommandStream(ctx)
	stream.Send(&agentv1.CommandAck{EndpointId: 2, Ok: true}) //nolint:errcheck
	waitConnected(t, reg, 2)

	key, _ := wgtypes.GenerateKey()
	removeDone := make(chan error, 1)
	go func() { removeDone <- reg.Get(2).RemovePeer(key, "") }()

	cmd, err := stream.Recv()
	if err != nil {
		t.Fatalf("recv command: %v", err)
	}
	if cmd.GetRemovePeer() == nil {
		t.Fatal("expected RemovePeerCommand")
	}
	if cmd.GetRemovePeer().PublicKey != key.String() {
		t.Errorf("public key: got %s, want %s", cmd.GetRemovePeer().PublicKey, key.String())
	}
	stream.Send(&agentv1.CommandAck{CommandId: cmd.CommandId, Ok: true}) //nolint:errcheck

	if err := <-removeDone; err != nil {
		t.Errorf("RemovePeer: %v", err)
	}
}

func TestIntegration_AgentNack_PropagatesError(t *testing.T) {
	reg, addr := startServer(t)
	client := dialClient(t, addr)

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	stream, _ := client.CommandStream(ctx)
	stream.Send(&agentv1.CommandAck{EndpointId: 3, Ok: true}) //nolint:errcheck
	waitConnected(t, reg, 3)

	key, _ := wgtypes.GenerateKey()
	addDone := make(chan error, 1)
	psk, _ := wgtypes.GenerateKey()
	go func() { addDone <- reg.Get(3).AddPeer(key, psk, "10.0.0.3/32", "") }()

	cmd, _ := stream.Recv()
	stream.Send(&agentv1.CommandAck{ //nolint:errcheck
		CommandId: cmd.CommandId,
		Ok:        false,
		Error:     "wgctrl: operation not permitted",
	})

	err := <-addDone
	if err == nil {
		t.Fatal("expected error, got nil")
	}
	if err.Error() != "agent error: wgctrl: operation not permitted" {
		t.Errorf("unexpected error: %v", err)
	}
}

func TestIntegration_AgentDisconnect_UnblocksAddPeer(t *testing.T) {
	reg, addr := startServer(t)
	client := dialClient(t, addr)

	ctx, cancel := context.WithCancel(context.Background())

	stream, _ := client.CommandStream(ctx)
	stream.Send(&agentv1.CommandAck{EndpointId: 4, Ok: true}) //nolint:errcheck
	waitConnected(t, reg, 4)

	key, _ := wgtypes.GenerateKey()
	psk4, _ := wgtypes.GenerateKey()
	addDone := make(chan error, 1)
	go func() { addDone <- reg.Get(4).AddPeer(key, psk4, "10.0.0.4/32", "") }()

	// Consume the command so AddPeer is past the send step and blocked on ack.
	stream.Recv() //nolint:errcheck

	// Disconnect the agent.
	cancel()

	err := <-addDone
	if err == nil || err.Error() != "agent disconnected" {
		t.Errorf("expected 'agent disconnected', got: %v", err)
	}
}

func TestIntegration_Deregisters_OnDisconnect(t *testing.T) {
	reg, addr := startServer(t)
	client := dialClient(t, addr)

	ctx, cancel := context.WithCancel(context.Background())

	stream, _ := client.CommandStream(ctx)
	stream.Send(&agentv1.CommandAck{EndpointId: 5, Ok: true}) //nolint:errcheck
	waitConnected(t, reg, 5)

	cancel()
	waitDisconnected(t, reg, 5)

	if _, ok := reg.Get(5).(peermanager.NoopPeerManager); !ok {
		t.Error("expected NoopPeerManager after disconnect")
	}
}

func TestIntegration_Reconnect(t *testing.T) {
	reg, addr := startServer(t)
	client := dialClient(t, addr)

	// First connection.
	ctx1, cancel1 := context.WithCancel(context.Background())
	stream1, _ := client.CommandStream(ctx1)
	stream1.Send(&agentv1.CommandAck{EndpointId: 6, Ok: true}) //nolint:errcheck
	waitConnected(t, reg, 6)

	cancel1()
	waitDisconnected(t, reg, 6)

	// Second connection — same endpoint.
	ctx2, cancel2 := context.WithCancel(context.Background())
	defer cancel2()
	stream2, _ := client.CommandStream(ctx2)
	stream2.Send(&agentv1.CommandAck{EndpointId: 6, Ok: true}) //nolint:errcheck
	waitConnected(t, reg, 6)

	// Verify the new stream is live by doing a full round-trip.
	key, _ := wgtypes.GenerateKey()
	psk6, _ := wgtypes.GenerateKey()
	addDone := make(chan error, 1)
	go func() { addDone <- reg.Get(6).AddPeer(key, psk6, "10.0.0.6/32", "") }()

	cmd, _ := stream2.Recv()
	stream2.Send(&agentv1.CommandAck{CommandId: cmd.CommandId, Ok: true}) //nolint:errcheck

	if err := <-addDone; err != nil {
		t.Errorf("AddPeer after reconnect: %v", err)
	}
}
