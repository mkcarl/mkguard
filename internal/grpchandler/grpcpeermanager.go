package grpchandler

import (
	"errors"
	"fmt"
	"sync"
	"sync/atomic"

	"golang.zx2c4.com/wireguard/wgctrl/wgtypes"

	agentv1 "mkguard/gen/go/mkguard/v1"
	"mkguard/internal/peermanager"
)

type ackResult struct {
	ok  bool
	err string
}

// GrpcPeerManager implements peermanager.PeerManager by forwarding commands
// over the agent's CommandStream and blocking until the agent acks each one.
type GrpcPeerManager struct {
	CmdCh   chan *agentv1.PeerCommand
	mu      sync.Mutex
	pending map[string]chan ackResult
	done    chan struct{}
}

var cmdSeq atomic.Int64

func newGrpcPeerManager() *GrpcPeerManager {
	return &GrpcPeerManager{
		CmdCh:   make(chan *agentv1.PeerCommand, 16),
		pending: make(map[string]chan ackResult),
		done:    make(chan struct{}),
	}
}

// Close signals stream teardown and unblocks any waiting callers.
func (pm *GrpcPeerManager) Close() {
	pm.mu.Lock()
	defer pm.mu.Unlock()
	select {
	case <-pm.done:
	default:
		close(pm.done)
	}
}

// RouteAck delivers a received ack to the blocked caller waiting on that command_id.
func (pm *GrpcPeerManager) RouteAck(ack *agentv1.CommandAck) {
	pm.mu.Lock()
	ch, ok := pm.pending[ack.CommandId]
	pm.mu.Unlock()
	if ok {
		ch <- ackResult{ok: ack.Ok, err: ack.Error}
	}
}

func (pm *GrpcPeerManager) sendCommand(cmd *agentv1.PeerCommand) error {
	ackCh := make(chan ackResult, 1)
	pm.mu.Lock()
	pm.pending[cmd.CommandId] = ackCh
	pm.mu.Unlock()
	defer func() {
		pm.mu.Lock()
		delete(pm.pending, cmd.CommandId)
		pm.mu.Unlock()
	}()

	select {
	case pm.CmdCh <- cmd:
	case <-pm.done:
		return errors.New("agent disconnected")
	}

	select {
	case res := <-ackCh:
		if !res.ok {
			return fmt.Errorf("agent error: %s", res.err)
		}
		return nil
	case <-pm.done:
		return errors.New("agent disconnected")
	}
}

func (pm *GrpcPeerManager) AddPeer(pubKey wgtypes.Key, presharedKey wgtypes.Key, vpnIP string, traceID string) error {
	id := nextCmdID()
	return pm.sendCommand(&agentv1.PeerCommand{
		CommandId: id,
		TraceId:   traceID,
		Payload: &agentv1.PeerCommand_AddPeer{
			AddPeer: &agentv1.AddPeerCommand{
				PublicKey:    pubKey.String(),
				VpnIp:        vpnIP,
				PresharedKey: presharedKey.String(),
			},
		},
	})
}

func (pm *GrpcPeerManager) RemovePeer(pubKey wgtypes.Key, traceID string) error {
	id := nextCmdID()
	return pm.sendCommand(&agentv1.PeerCommand{
		CommandId: id,
		TraceId:   traceID,
		Payload: &agentv1.PeerCommand_RemovePeer{
			RemovePeer: &agentv1.RemovePeerCommand{
				PublicKey: pubKey.String(),
			},
		},
	})
}

func (pm *GrpcPeerManager) Reconcile(peers []peermanager.DesiredPeer, traceID string) error {
	entries := make([]*agentv1.ReconcilePeerEntry, len(peers))
	for i, p := range peers {
		entries[i] = &agentv1.ReconcilePeerEntry{
			PublicKey:   p.PublicKey.String(),
			PresharedKey: p.PresharedKey.String(),
			VpnIp:       p.VpnIP,
		}
	}
	return pm.sendCommand(&agentv1.PeerCommand{
		CommandId: nextCmdID(),
		TraceId:   traceID,
		Payload: &agentv1.PeerCommand_Reconcile{
			Reconcile: &agentv1.ReconcileCommand{Peers: entries},
		},
	})
}

func nextCmdID() string {
	return fmt.Sprintf("cmd-%d", cmdSeq.Add(1))
}
