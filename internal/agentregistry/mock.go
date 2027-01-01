package agentregistry

import "mkguard/internal/peermanager"

// MockRegistry satisfies Registry for every endpoint ID, using a single PeerManager.
type MockRegistry struct {
	PM peermanager.PeerManager
}

func (m *MockRegistry) Get(_ int64) peermanager.PeerManager { return m.PM }
func (m *MockRegistry) IsConnected(_ int64) bool            { return true }
