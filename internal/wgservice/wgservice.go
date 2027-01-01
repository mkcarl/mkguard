package wgservice

import (
	"fmt"
	"net"
	"strings"

	"golang.zx2c4.com/wireguard/wgctrl"
	"golang.zx2c4.com/wireguard/wgctrl/wgtypes"
)

// Service manages WireGuard peers on the local interface.
// Requires CAP_NET_ADMIN (run agent as root or with the capability).
type Service struct {
	client    *wgctrl.Client
	ifaceName string
	// serverPublicKey and serverEndpoint are included in GetPeerConfig output.
	serverPublicKey string
	serverEndpoint  string
}

// New creates a Service. ifaceName is the WireGuard interface (e.g. "wg0").
// serverPublicKey and serverEndpoint are included verbatim in GetPeerConfig output.
func New(ifaceName, serverPublicKey, serverEndpoint string) (*Service, error) {
	c, err := wgctrl.New()
	if err != nil {
		return nil, fmt.Errorf("wgctrl.New: %w", err)
	}
	return &Service{
		client:          c,
		ifaceName:       ifaceName,
		serverPublicKey: serverPublicKey,
		serverEndpoint:  serverEndpoint,
	}, nil
}

// Close releases the underlying wgctrl client.
func (s *Service) Close() error {
	return s.client.Close()
}

// AddPeer adds a peer by public key, preshared key, and allowed IP ranges.
// The caller (API) is responsible for generating the keypair.
func (s *Service) AddPeer(pubKey wgtypes.Key, presharedKey wgtypes.Key, allowedIPs []net.IPNet) error {
	cfg := wgtypes.Config{
		Peers: []wgtypes.PeerConfig{
			{
				PublicKey:         pubKey,
				PresharedKey:      &presharedKey,
				ReplaceAllowedIPs: true,
				AllowedIPs:        allowedIPs,
			},
		},
	}
	if err := s.client.ConfigureDevice(s.ifaceName, cfg); err != nil {
		return fmt.Errorf("add peer %s: %w", pubKey, err)
	}
	return nil
}

// RemovePeer removes a peer by public key.
func (s *Service) RemovePeer(pubKey wgtypes.Key) error {
	cfg := wgtypes.Config{
		Peers: []wgtypes.PeerConfig{
			{
				PublicKey: pubKey,
				Remove:    true,
			},
		},
	}
	if err := s.client.ConfigureDevice(s.ifaceName, cfg); err != nil {
		return fmt.Errorf("remove peer %s: %w", pubKey, err)
	}
	return nil
}

// GetPeerConfig returns the wg-quick [Peer] config block for the given public key.
// Returns an error if the peer is not found on the interface.
func (s *Service) GetPeerConfig(pubKey wgtypes.Key) (string, error) {
	dev, err := s.client.Device(s.ifaceName)
	if err != nil {
		return "", fmt.Errorf("get device %s: %w", s.ifaceName, err)
	}

	for _, p := range dev.Peers {
		if p.PublicKey == pubKey {
			ips := make([]string, len(p.AllowedIPs))
			for i, ip := range p.AllowedIPs {
				ips[i] = ip.String()
			}

			var sb strings.Builder
			sb.WriteString("[Peer]\n")
			fmt.Fprintf(&sb, "PublicKey = %s\n", s.serverPublicKey)
			if s.serverEndpoint != "" {
				fmt.Fprintf(&sb, "Endpoint = %s\n", s.serverEndpoint)
			}
			if len(ips) > 0 {
				fmt.Fprintf(&sb, "AllowedIPs = %s\n", strings.Join(ips, ", "))
			}
			return sb.String(), nil
		}
	}

	return "", fmt.Errorf("peer %s not found on %s", pubKey, s.ifaceName)
}

// ListPeers returns all current peers on the interface.
func (s *Service) ListPeers() ([]wgtypes.Peer, error) {
	dev, err := s.client.Device(s.ifaceName)
	if err != nil {
		return nil, fmt.Errorf("get device %s: %w", s.ifaceName, err)
	}
	return dev.Peers, nil
}
