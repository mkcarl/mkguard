package peermanager

import "golang.zx2c4.com/wireguard/wgctrl/wgtypes"

type DesiredPeer struct {
	PublicKey    wgtypes.Key
	PresharedKey wgtypes.Key
	VpnIP        string
}

type PeerManager interface {
	AddPeer(pubKey wgtypes.Key, presharedKey wgtypes.Key, vpnIP string, traceID string) error
	RemovePeer(pubKey wgtypes.Key, traceID string) error
	Reconcile(peers []DesiredPeer, traceID string) error
}

type NoopPeerManager struct{}

func (NoopPeerManager) AddPeer(_ wgtypes.Key, _ wgtypes.Key, _ string, _ string) error { return nil }
func (NoopPeerManager) RemovePeer(_ wgtypes.Key, _ string) error                        { return nil }
func (NoopPeerManager) Reconcile(_ []DesiredPeer, _ string) error                       { return nil }
