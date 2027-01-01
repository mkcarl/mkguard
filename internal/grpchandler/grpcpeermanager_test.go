package grpchandler

import (
	"fmt"
	"sync"
	"testing"

	"golang.zx2c4.com/wireguard/wgctrl/wgtypes"

	agentv1 "mkguard/gen/go/mkguard/v1"
)

func TestAddPeer_Success(t *testing.T) {
	pm := newGrpcPeerManager()
	key, _ := wgtypes.GenerateKey()

	errCh := make(chan error, 1)
	psk, _ := wgtypes.GenerateKey()
	go func() { errCh <- pm.AddPeer(key, psk, "10.0.0.2/32", "") }()

	cmd := <-pm.CmdCh
	ap := cmd.GetAddPeer()
	if ap == nil {
		t.Fatal("expected AddPeerCommand payload")
	}
	if ap.PublicKey != key.String() {
		t.Errorf("public key: got %s, want %s", ap.PublicKey, key.String())
	}
	if ap.VpnIp != "10.0.0.2/32" {
		t.Errorf("vpn_ip: got %s, want 10.0.0.2/32", ap.VpnIp)
	}

	pm.RouteAck(&agentv1.CommandAck{CommandId: cmd.CommandId, Ok: true})

	if err := <-errCh; err != nil {
		t.Errorf("unexpected error: %v", err)
	}
}

func TestAddPeer_AgentReportsError(t *testing.T) {
	pm := newGrpcPeerManager()
	key, _ := wgtypes.GenerateKey()

	errCh := make(chan error, 1)
	psk, _ := wgtypes.GenerateKey()
	go func() { errCh <- pm.AddPeer(key, psk, "10.0.0.2/32", "") }()

	cmd := <-pm.CmdCh
	pm.RouteAck(&agentv1.CommandAck{CommandId: cmd.CommandId, Ok: false, Error: "wgctrl: permission denied"})

	err := <-errCh
	if err == nil {
		t.Fatal("expected error, got nil")
	}
	if err.Error() != "agent error: wgctrl: permission denied" {
		t.Errorf("unexpected error message: %v", err)
	}
}

func TestAddPeer_DisconnectBeforeSend(t *testing.T) {
	pm := newGrpcPeerManager()
	pm.Close()

	key, _ := wgtypes.GenerateKey()
	psk, _ := wgtypes.GenerateKey()
	err := pm.AddPeer(key, psk, "10.0.0.2/32", "")
	if err == nil || err.Error() != "agent disconnected" {
		t.Errorf("expected 'agent disconnected', got: %v", err)
	}
}

func TestAddPeer_DisconnectWhileWaitingForAck(t *testing.T) {
	pm := newGrpcPeerManager()
	key, _ := wgtypes.GenerateKey()

	errCh := make(chan error, 1)
	psk, _ := wgtypes.GenerateKey()
	go func() { errCh <- pm.AddPeer(key, psk, "10.0.0.2/32", "") }()

	// Drain the command so AddPeer is past the send step and blocked on ack.
	<-pm.CmdCh
	pm.Close()

	err := <-errCh
	if err == nil || err.Error() != "agent disconnected" {
		t.Errorf("expected 'agent disconnected', got: %v", err)
	}
}

func TestRemovePeer_Success(t *testing.T) {
	pm := newGrpcPeerManager()
	key, _ := wgtypes.GenerateKey()

	errCh := make(chan error, 1)
	go func() { errCh <- pm.RemovePeer(key, "") }()

	cmd := <-pm.CmdCh
	rp := cmd.GetRemovePeer()
	if rp == nil {
		t.Fatal("expected RemovePeerCommand payload")
	}
	if rp.PublicKey != key.String() {
		t.Errorf("public key: got %s, want %s", rp.PublicKey, key.String())
	}

	pm.RouteAck(&agentv1.CommandAck{CommandId: cmd.CommandId, Ok: true})

	if err := <-errCh; err != nil {
		t.Errorf("unexpected error: %v", err)
	}
}

func TestClose_Idempotent(t *testing.T) {
	pm := newGrpcPeerManager()
	pm.Close()
	pm.Close() // must not panic
}

func TestRouteAck_UnknownCommandID(t *testing.T) {
	pm := newGrpcPeerManager()
	// Unknown command_id — must not panic or block.
	pm.RouteAck(&agentv1.CommandAck{CommandId: "no-such-cmd", Ok: true})
}

func TestConcurrentCommands(t *testing.T) {
	pm := newGrpcPeerManager()
	const n = 8

	keys := make([]wgtypes.Key, n)
	for i := range keys {
		keys[i], _ = wgtypes.GenerateKey()
	}

	errs := make([]error, n)
	var wg sync.WaitGroup
	wg.Add(n)
	psks := make([]wgtypes.Key, n)
	for i := range psks {
		psks[i], _ = wgtypes.GenerateKey()
	}
	for i := 0; i < n; i++ {
		i := i
		go func() {
			defer wg.Done()
			errs[i] = pm.AddPeer(keys[i], psks[i], fmt.Sprintf("10.0.0.%d/32", i+2), "")
		}()
	}

	// Drain and ack all n commands in whatever order they arrive.
	for i := 0; i < n; i++ {
		cmd := <-pm.CmdCh
		pm.RouteAck(&agentv1.CommandAck{CommandId: cmd.CommandId, Ok: true})
	}

	wg.Wait()
	for i, err := range errs {
		if err != nil {
			t.Errorf("goroutine %d: unexpected error: %v", i, err)
		}
	}
}
