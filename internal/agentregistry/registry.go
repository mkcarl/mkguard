package agentregistry

import (
	"sync"

	"mkguard/internal/peermanager"
)

// Registry is the interface consumed by HTTP handlers.
type Registry interface {
	Get(endpointID int64) peermanager.PeerManager
	IsConnected(endpointID int64) bool
}

// AgentRegistry is the real implementation backed by connected gRPC agents.
type AgentRegistry struct {
	mu      sync.RWMutex
	entries map[int64]peermanager.PeerManager
}

func New() *AgentRegistry {
	return &AgentRegistry{entries: make(map[int64]peermanager.PeerManager)}
}

func (r *AgentRegistry) Register(endpointID int64, pm peermanager.PeerManager) {
	r.mu.Lock()
	r.entries[endpointID] = pm
	r.mu.Unlock()
}

func (r *AgentRegistry) Get(endpointID int64) peermanager.PeerManager {
	r.mu.RLock()
	pm, ok := r.entries[endpointID]
	r.mu.RUnlock()
	if !ok {
		return peermanager.NoopPeerManager{}
	}
	return pm
}

func (r *AgentRegistry) Deregister(endpointID int64) {
	r.mu.Lock()
	delete(r.entries, endpointID)
	r.mu.Unlock()
}

func (r *AgentRegistry) IsConnected(endpointID int64) bool {
	r.mu.RLock()
	_, ok := r.entries[endpointID]
	r.mu.RUnlock()
	return ok
}
