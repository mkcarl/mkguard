# Data Pipeline

## Overview

The agent collects two types of raw events from VPN nodes and ships them to the API via gRPC. The API resolves peer identity and inserts into ClickHouse.

```
VPN Node                          API Server                    ClickHouse
┌─────────────┐                  ┌──────────────┐              ┌─────────────────┐
│ wgctrl poll  │──ReportRawWgStat──►│              │──batch──────►│ raw_wg_peer_stat│
│              │  (client stream)│  AgentHandler │              │                 │
│ CoreDNS logs │──ReportRawDnsQuery►│              │──batch──────►│ raw_dns_queries │
└─────────────┘  (unary)         └──────────────┘              └─────────────────┘
                                        │
                                        ▼
                                  PeerResolver
                                  (public_key or vpn_ip → user_id, peer_id, device_id)
```

## ClickHouse Tables

### `raw_wg_peer_stat`

WireGuard peer traffic deltas, collected every 60s.

| Column | Type | Description |
|--------|------|-------------|
| `ts` | DateTime64(3) | Collection timestamp |
| `user_id` | String | Supabase user UUID |
| `peer_id` | String | WireGuard public key |
| `device_id` | String | Device UUID (placeholder for now) |
| `rx_bytes` | UInt64 | Bytes received (delta) |
| `tx_bytes` | UInt64 | Bytes transmitted (delta) |
| `last_handshake` | DateTime64(3) | Last WireGuard handshake time |

### `raw_dns_queries`

DNS query events from CoreDNS logs.

| Column | Type | Description |
|--------|------|-------------|
| `ts` | DateTime64(3) | Query timestamp |
| `user_id` | UUID | Supabase user UUID |
| `peer_id` | String | WireGuard public key |
| `device_id` | String | Device UUID (placeholder for now) |
| `query_name` | String | Domain name (without trailing dot) |
| `query_type` | LowCardinality(String) | A, AAAA, CNAME, MX, etc. |
| `response_code` | LowCardinality(String) | NOERROR, NXDOMAIN, SERVFAIL, etc. |
| `query_duration_ms` | Float64 | CoreDNS resolution time in ms |

Both tables use `MergeTree()` engine, `PARTITION BY toYYYYMM(ts)`.

## gRPC RPCs

Defined in `proto/mkguard/v1/agent.proto`:

| RPC | Type | Description |
|-----|------|-------------|
| `ReportRawWgStat` | Client streaming | Agent sends one message per peer per interval |
| `ReportRawDnsQuery` | Unary | Agent sends a batch of DNS queries |
| `CommandStream` | Bidirectional | Peer management commands (see `docs/CommandStream.md`) |

## Peer Resolver (`internal/peerresolver`)

Maps raw identifiers to user/peer/device IDs before ClickHouse insertion.

| Method | Lookup key | Use case |
|--------|-----------|----------|
| `Resolve(ctx, publicKey)` | WireGuard public key | WG stats |
| `ResolveByVpnIP(ctx, ip)` | VPN IP (e.g. `10.0.0.2`) | DNS queries |

Both methods use an in-memory cache with `singleflight` deduplication. The VPN IP lookup strips the CIDR mask (`split_part(vpn_ip, '/', 1)`) since the DB stores IPs as `10.0.0.2/32` but CoreDNS logs bare IPs.

## Relevant Files

| File | Purpose |
|------|---------|
| `internal/grpchandler/agent.go` | `ReportRawWgStat`, `ReportRawDnsQuery`, `CommandStream` handlers |
| `internal/models/models.go` | `ChRawWgPeerStat`, `ChRawDnsQuery` structs |
| `internal/peerresolver/resolver.go` | Peer identity resolution + caching |
| `internal/db/db.go` | PostgreSQL + ClickHouse connection helpers |

## Future

| Stage | Technology | Status |
|-------|-----------|--------|
| Ingest | Go agent → gRPC → ClickHouse | Done |
| Transform | dbt | Planned |
| Visualisation | Grafana or Metabase | Planned |
| Orchestration | Airflow or cron | Planned |
