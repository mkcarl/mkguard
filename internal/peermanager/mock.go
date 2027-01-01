package peermanager

import (
	"go.uber.org/zap"
	"golang.zx2c4.com/wireguard/wgctrl/wgtypes"
)

type MockPeerManager struct {
	Log *zap.Logger
}

func (m *MockPeerManager) AddPeer(pubKey wgtypes.Key, presharedKey wgtypes.Key, vpnIP string, traceID string) error {
	m.Log.Info("mock AddPeer", zap.String("pub_key", pubKey.String()), zap.String("vpn_ip", vpnIP), zap.String("trace_id", traceID))
	return nil
}

func (m *MockPeerManager) RemovePeer(pubKey wgtypes.Key, traceID string) error {
	m.Log.Info("mock RemovePeer", zap.String("pub_key", pubKey.String()), zap.String("trace_id", traceID))
	return nil
}

func (m *MockPeerManager) Reconcile(peers []DesiredPeer, traceID string) error {
	m.Log.Info("mock Reconcile", zap.Int("peer_count", len(peers)), zap.String("trace_id", traceID))
	return nil
}
