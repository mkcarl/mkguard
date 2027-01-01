# CommandStream — Agent <-> API gRPC Command Channel

## Overview

`CommandStream` is a long-lived bidirectional gRPC stream opened by the agent on startup.
It carries peer management commands from the API to the agent and acknowledgements back.

```
Agent  ──────────────────────────────────────►  API
       stream CommandAck  (agent → API)
       ◄──────────────────────────────────────
       stream PeerCommand (API → agent)
```

```protobuf
rpc CommandStream(stream CommandAck) returns (stream PeerCommand);
```

## Connection Lifecycle

### 1. Agent connects

The agent dials `GRPC_ADDR` (default `localhost:50051`) and opens `CommandStream`.
It sends a registration `CommandAck` with `endpoint_id`, `current_peers` (public keys currently on the WG interface), and `command_id` empty:

```
Agent → API:  CommandAck { endpoint_id: 7, ok: true, current_peers: ["key1", "key2"] }
```

### 2. API registers and reconciles

The handler creates a `GrpcPeerManager`, calls `registry.Register(endpointID, pm)`, then runs `reconcilePeers()` — comparing the agent's `current_peers` against the database to add missing or remove stale peers.

### 3. Command exchange

```
HTTP handler
  └─► GrpcPeerManager.AddPeer / RemovePeer
        └─► enqueues PeerCommand onto pm.CmdCh
              └─► pump goroutine calls stream.Send(cmd)
                    └─► Agent receives PeerCommand, executes via wgctrl
                          └─► Agent sends CommandAck { command_id, ok, error }
                                └─► API recv loop calls pm.RouteAck(ack)
                                      └─► HTTP handler unblocks, returns response
```

### 4. Disconnection

When the stream ends (network drop, agent restart):

```go
pm.Close()                       // closes done chan, unblocks waiting HTTP handlers
registry.Deregister(endpointID)  // falls back to NoopPeerManager
```

The agent reconnects automatically with a 5-second backoff.

## Message Types

```protobuf
message PeerCommand {
  string command_id = 1;
  oneof payload {
    AddPeerCommand    add_peer    = 2;
    RemovePeerCommand remove_peer = 3;
    ReconcileCommand  reconcile   = 5;
  }
  string trace_id = 4;
}

message AddPeerCommand {
  string public_key    = 1;
  string vpn_ip        = 2;  // CIDR, e.g. "10.0.0.2/32"
  string preshared_key = 3;
}

message RemovePeerCommand {
  string public_key = 1;
}

message ReconcileCommand {
  repeated ReconcilePeerEntry peers = 1;
}

message ReconcilePeerEntry {
  string public_key    = 1;
  string preshared_key = 2;
  string vpn_ip        = 3;
}

message CommandAck {
  string command_id           = 1;  // matches PeerCommand.command_id; empty on registration
  int64  endpoint_id          = 2;  // set only on registration
  bool   ok                   = 3;
  string error                = 4;
  repeated string current_peers = 5; // set only on registration
}
```

## Concurrency Model

| Component | Role |
|-----------|------|
| `GrpcPeerManager.CmdCh` | Buffered channel (size 16) decoupling HTTP goroutines from the stream pump |
| `GrpcPeerManager.pending` | Mutex-guarded map of `command_id -> ackCh`; supports concurrent in-flight commands |
| `pm.done` | Closed on disconnect; unblocks all waiting `AddPeer`/`RemovePeer` calls immediately |
| pump goroutine | Single writer on `stream.Send` — serialises concurrent commands onto the stream |
| recv loop | Single reader on `stream.Recv` — routes acks to the correct waiting goroutine |

## mTLS

Both the API (server) and agent (client) support mTLS via env vars:

- **API**: `GRPC_CERT_FILE`, `GRPC_KEY_FILE`, `GRPC_CA_FILE`
- **Agent**: same env vars

When cert files are not set, the connection falls back to insecure credentials with a warning log.

## Relevant Files

| File | Purpose |
|------|---------|
| `proto/mkguard/v1/agent.proto` | RPC + message definitions |
| `gen/go/mkguard/v1/` | Generated Go stubs (do not edit) |
| `internal/grpchandler/agent.go` | `AgentHandler.CommandStream` server-side handler |
| `internal/grpchandler/grpcpeermanager.go` | `GrpcPeerManager` — PeerManager backed by the stream |
| `internal/agentregistry/registry.go` | Maps endpoint ID -> active PeerManager |
| `cmd/agent/main.go` | Agent-side `runCommandStream` loop |
