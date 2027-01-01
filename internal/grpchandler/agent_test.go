package grpchandler

import (
	"context"
	"io"
	"testing"
	"time"

	"go.uber.org/zap"
	"golang.zx2c4.com/wireguard/wgctrl/wgtypes"
	"google.golang.org/grpc/metadata"

	agentv1 "mkguard/gen/go/mkguard/v1"
	"mkguard/internal/agentregistry"
	"mkguard/internal/peermanager"
)

// mockCommandStream implements agentv1.AgentService_CommandStreamServer.
type mockCommandStream struct {
	ctx    context.Context
	recvCh <-chan *agentv1.CommandAck
	sendCh chan<- *agentv1.PeerCommand
}

func (m *mockCommandStream) Recv() (*agentv1.CommandAck, error) {
	select {
	case ack, ok := <-m.recvCh:
		if !ok {
			return nil, io.EOF
		}
		return ack, nil
	case <-m.ctx.Done():
		return nil, m.ctx.Err()
	}
}

func (m *mockCommandStream) Send(cmd *agentv1.PeerCommand) error {
	select {
	case m.sendCh <- cmd:
		return nil
	case <-m.ctx.Done():
		return m.ctx.Err()
	}
}

func (m *mockCommandStream) Context() context.Context      { return m.ctx }
func (m *mockCommandStream) SetHeader(metadata.MD) error   { return nil }
func (m *mockCommandStream) SendHeader(metadata.MD) error  { return nil }
func (m *mockCommandStream) SetTrailer(metadata.MD)        {}
func (m *mockCommandStream) SendMsg(any) error             { return nil }
func (m *mockCommandStream) RecvMsg(any) error             { return nil }

func newMockStream(ctx context.Context) (*mockCommandStream, chan<- *agentv1.CommandAck, <-chan *agentv1.PeerCommand) {
	recvCh := make(chan *agentv1.CommandAck, 8)
	sendCh := make(chan *agentv1.PeerCommand, 8)
	stream := &mockCommandStream{ctx: ctx, recvCh: recvCh, sendCh: sendCh}
	return stream, recvCh, sendCh
}

func newHandler() *AgentHandler {
	return &AgentHandler{
		Registry: agentregistry.New(),
		Log:      zap.NewNop(),
	}
}

// waitForGrpcPeerManager polls the registry until a *GrpcPeerManager is
// registered for endpointID, failing the test if it doesn't appear within 100ms.
func waitForGrpcPeerManager(t *testing.T, reg *agentregistry.AgentRegistry, endpointID int64) *GrpcPeerManager {
	t.Helper()
	deadline := time.Now().Add(100 * time.Millisecond)
	for time.Now().Before(deadline) {
		if gpm, ok := reg.Get(endpointID).(*GrpcPeerManager); ok {
			return gpm
		}
		time.Sleep(time.Millisecond)
	}
	t.Fatal("timed out waiting for agent registration")
	return nil
}

// TestCommandStream_RegistrationError verifies that a stream error on the
// first Recv (before registration) is propagated without panicking.
func TestCommandStream_RegistrationError(t *testing.T) {
	h := newHandler()
	ctx, cancel := context.WithCancel(context.Background())
	stream, _, _ := newMockStream(ctx)

	// Cancel before the handler reads the registration message.
	cancel()

	err := h.CommandStream(stream)
	if err == nil {
		t.Error("expected error, got nil")
	}
}

// TestCommandStream_RegistersAndDeregisters verifies the agent is present in
// the registry while the stream is open and removed after it closes.
func TestCommandStream_RegistersAndDeregisters(t *testing.T) {
	h := newHandler()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	stream, recvCh, _ := newMockStream(ctx)

	handlerDone := make(chan error, 1)
	go func() { handlerDone <- h.CommandStream(stream) }()

	// Send registration.
	recvCh <- &agentv1.CommandAck{EndpointId: 42, Ok: true}

	// Registry should have a *GrpcPeerManager.
	waitForGrpcPeerManager(t, h.Registry, 42)

	// Close the stream; handler should deregister.
	close(recvCh)
	<-handlerDone

	if _, ok := h.Registry.Get(42).(peermanager.NoopPeerManager); !ok {
		t.Error("expected NoopPeerManager after disconnect")
	}
}

// TestCommandStream_ForwardsCommandAndAck is an end-to-end test of the full
// send → stream → ack → unblock flow.
func TestCommandStream_ForwardsCommandAndAck(t *testing.T) {
	h := newHandler()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	stream, recvCh, sendCh := newMockStream(ctx)

	go h.CommandStream(stream) //nolint:errcheck

	// Register agent for endpoint 7.
	recvCh <- &agentv1.CommandAck{EndpointId: 7, Ok: true}
	pm := waitForGrpcPeerManager(t, h.Registry, 7)

	key, _ := wgtypes.GenerateKey()
	addDone := make(chan error, 1)
	psk, _ := wgtypes.GenerateKey()
	go func() { addDone <- pm.AddPeer(key, psk, "10.0.0.5/32", "") }()

	// Simulate the agent: receive the command, validate it, send back an ack.
	cmd := <-sendCh
	ap := cmd.GetAddPeer()
	if ap == nil {
		t.Fatal("expected AddPeerCommand")
	}
	if ap.PublicKey != key.String() {
		t.Errorf("public key: got %s, want %s", ap.PublicKey, key.String())
	}
	recvCh <- &agentv1.CommandAck{CommandId: cmd.CommandId, Ok: true}

	if err := <-addDone; err != nil {
		t.Errorf("AddPeer returned unexpected error: %v", err)
	}
}

// TestCommandStream_AgentNackPropagated verifies that a failed ack from the
// agent surfaces as an error to the HTTP handler.
func TestCommandStream_AgentNackPropagated(t *testing.T) {
	h := newHandler()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	stream, recvCh, sendCh := newMockStream(ctx)
	go h.CommandStream(stream) //nolint:errcheck

	recvCh <- &agentv1.CommandAck{EndpointId: 3, Ok: true}
	pm := waitForGrpcPeerManager(t, h.Registry, 3)

	key, _ := wgtypes.GenerateKey()
	addDone := make(chan error, 1)
	psk, _ := wgtypes.GenerateKey()
	go func() { addDone <- pm.AddPeer(key, psk, "10.0.0.3/32", "") }()

	cmd := <-sendCh
	recvCh <- &agentv1.CommandAck{CommandId: cmd.CommandId, Ok: false, Error: "device busy"}

	err := <-addDone
	if err == nil {
		t.Fatal("expected error from nack, got nil")
	}
	if err.Error() != "agent error: device busy" {
		t.Errorf("unexpected error: %v", err)
	}
}

// TestCommandStream_DisconnectUnblocksCallers verifies that closing the stream
// mid-flight unblocks any AddPeer callers with an "agent disconnected" error.
func TestCommandStream_DisconnectUnblocksCallers(t *testing.T) {
	h := newHandler()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	stream, recvCh, sendCh := newMockStream(ctx)
	go h.CommandStream(stream) //nolint:errcheck

	recvCh <- &agentv1.CommandAck{EndpointId: 5, Ok: true}
	pm := waitForGrpcPeerManager(t, h.Registry, 5)

	key, _ := wgtypes.GenerateKey()
	addDone := make(chan error, 1)
	psk, _ := wgtypes.GenerateKey()
	go func() { addDone <- pm.AddPeer(key, psk, "10.0.0.4/32", "") }()

	// Consume the command so AddPeer is past the send step.
	<-sendCh

	// Simulate stream close (agent disconnects).
	close(recvCh)

	err := <-addDone
	if err == nil || err.Error() != "agent disconnected" {
		t.Errorf("expected 'agent disconnected', got: %v", err)
	}
}
