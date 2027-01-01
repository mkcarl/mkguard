//go:build integration

package wgservice_test

import (
	"net"
	"os"
	"strings"
	"testing"

	"golang.zx2c4.com/wireguard/wgctrl/wgtypes"

	"mkguard/internal/wgservice"
)

// iface returns the WireGuard interface to test against.
// Override with WG_IFACE env var; defaults to "wg0".
func iface() string {
	if v := os.Getenv("WG_IFACE"); v != "" {
		return v
	}
	return "wg0"
}

func newTestService(t *testing.T) *wgservice.Service {
	t.Helper()
	t.Logf("connecting to wgctrl on interface %q", iface())
	svc, err := wgservice.New(
		iface(),
		os.Getenv("WG_SERVER_PUBKEY"),
		os.Getenv("WG_SERVER_ENDPOINT"),
	)
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	t.Cleanup(func() {
		t.Log("closing wgctrl client")
		svc.Close()
	})
	return svc
}

func mustCIDR(t *testing.T, s string) net.IPNet {
	t.Helper()
	_, cidr, err := net.ParseCIDR(s)
	if err != nil {
		t.Fatalf("ParseCIDR(%q): %v", s, err)
	}
	return *cidr
}

// TestAddRemovePeer verifies that a peer can be added and removed.
func TestAddRemovePeer(t *testing.T) {
	svc := newTestService(t)

	key, err := wgtypes.GenerateKey()
	if err != nil {
		t.Fatalf("GenerateKey: %v", err)
	}
	pubKey := key.PublicKey()
	cidr := mustCIDR(t, "10.0.0.99/32")
	t.Logf("generated throwaway key: %s", pubKey)

	t.Cleanup(func() {
		t.Logf("cleanup: removing peer %s", pubKey)
		svc.RemovePeer(pubKey)
	})

	t.Logf("adding peer with AllowedIPs %s", cidr.String())
	if err := svc.AddPeer(pubKey, []net.IPNet{cidr}); err != nil {
		t.Fatalf("AddPeer: %v", err)
	}

	t.Log("listing peers to verify add...")
	peers, err := svc.ListPeers()
	if err != nil {
		t.Fatalf("ListPeers: %v", err)
	}
	t.Logf("peer count after add: %d", len(peers))
	found := false
	for _, p := range peers {
		if p.PublicKey == pubKey {
			found = true
			break
		}
	}
	if !found {
		t.Error("peer not found after AddPeer")
	} else {
		t.Log("peer found OK")
	}

	t.Logf("removing peer %s", pubKey)
	if err := svc.RemovePeer(pubKey); err != nil {
		t.Fatalf("RemovePeer: %v", err)
	}

	t.Log("listing peers to verify removal...")
	peers, err = svc.ListPeers()
	if err != nil {
		t.Fatalf("ListPeers after remove: %v", err)
	}
	t.Logf("peer count after remove: %d", len(peers))
	for _, p := range peers {
		if p.PublicKey == pubKey {
			t.Error("peer still present after RemovePeer")
		}
	}
	t.Log("peer absent OK")
}

// TestAddPeer verifies that a peer can be added and appears in the peer list.
func TestAddPeer(t *testing.T) {
	svc := newTestService(t)

	key, err := wgtypes.GenerateKey()
	if err != nil {
		t.Fatalf("GenerateKey: %v", err)
	}
	pubKey := key.PublicKey()
	cidr := mustCIDR(t, "10.0.0.97/32")
	t.Logf("generated throwaway key: %s", pubKey)

	t.Cleanup(func() {
		t.Logf("cleanup: removing peer %s", pubKey)
		svc.RemovePeer(pubKey)
	})

	t.Logf("adding peer with AllowedIPs %s", cidr.String())
	if err := svc.AddPeer(pubKey, []net.IPNet{cidr}); err != nil {
		t.Fatalf("AddPeer: %v", err)
	}

	t.Log("listing peers to verify...")
	peers, err := svc.ListPeers()
	if err != nil {
		t.Fatalf("ListPeers: %v", err)
	}
	t.Logf("peer count: %d", len(peers))
	for _, p := range peers {
		if p.PublicKey == pubKey {
			t.Log("peer found OK")
			return
		}
	}
	t.Error("peer not found after AddPeer")
}

// TestRemovePeer verifies that an existing peer can be removed.
func TestRemovePeer(t *testing.T) {
	svc := newTestService(t)

	key, err := wgtypes.GenerateKey()
	if err != nil {
		t.Fatalf("GenerateKey: %v", err)
	}
	pubKey := key.PublicKey()
	cidr := mustCIDR(t, "10.0.0.96/32")
	t.Logf("generated throwaway key: %s", pubKey)

	t.Logf("adding peer (setup) with AllowedIPs %s", cidr.String())
	if err := svc.AddPeer(pubKey, []net.IPNet{cidr}); err != nil {
		t.Fatalf("AddPeer (setup): %v", err)
	}

	t.Logf("removing peer %s", pubKey)
	if err := svc.RemovePeer(pubKey); err != nil {
		t.Fatalf("RemovePeer: %v", err)
	}

	t.Log("listing peers to verify removal...")
	peers, err := svc.ListPeers()
	if err != nil {
		t.Fatalf("ListPeers: %v", err)
	}
	t.Logf("peer count after remove: %d", len(peers))
	for _, p := range peers {
		if p.PublicKey == pubKey {
			t.Error("peer still present after RemovePeer")
		}
	}
	t.Log("peer absent OK")
}

// TestListPeers verifies that ListPeers returns without error on a live interface.
func TestListPeers(t *testing.T) {
	svc := newTestService(t)

	t.Log("listing peers...")
	peers, err := svc.ListPeers()
	if err != nil {
		t.Fatalf("ListPeers: %v", err)
	}
	t.Logf("peer count: %d", len(peers))
	for _, p := range peers {
		t.Logf("  peer: %s allowedIPs: %v lastHandshake: %s", p.PublicKey, p.AllowedIPs, p.LastHandshakeTime)
	}
}

// TestGetPeerConfig verifies the [Peer] block format for an existing peer.
func TestGetPeerConfig(t *testing.T) {
	svc := newTestService(t)

	key, err := wgtypes.GenerateKey()
	if err != nil {
		t.Fatalf("GenerateKey: %v", err)
	}
	pubKey := key.PublicKey()
	cidr := mustCIDR(t, "10.0.0.98/32")
	t.Logf("generated throwaway key: %s", pubKey)

	t.Cleanup(func() {
		t.Logf("cleanup: removing peer %s", pubKey)
		svc.RemovePeer(pubKey)
	})

	t.Logf("adding peer with AllowedIPs %s", cidr.String())
	if err := svc.AddPeer(pubKey, []net.IPNet{cidr}); err != nil {
		t.Fatalf("AddPeer: %v", err)
	}

	t.Log("fetching peer config...")
	cfg, err := svc.GetPeerConfig(pubKey)
	if err != nil {
		t.Fatalf("GetPeerConfig: %v", err)
	}
	t.Logf("peer config:\n%s", cfg)

	if !strings.HasPrefix(cfg, "[Peer]\n") {
		t.Errorf("expected [Peer] header, got: %q", cfg)
	}
	if !strings.Contains(cfg, "10.0.0.98/32") {
		t.Errorf("expected AllowedIPs in config, got: %q", cfg)
	}
}

// TestGetPeerConfig_NotFound verifies an error is returned for an unknown key.
func TestGetPeerConfig_NotFound(t *testing.T) {
	svc := newTestService(t)

	key, err := wgtypes.GenerateKey()
	if err != nil {
		t.Fatalf("GenerateKey: %v", err)
	}
	pubKey := key.PublicKey()
	t.Logf("looking up unknown key: %s", pubKey)

	_, err = svc.GetPeerConfig(pubKey)
	if err == nil {
		t.Error("expected error for unknown peer, got nil")
	} else {
		t.Logf("got expected error: %v", err)
	}
}
