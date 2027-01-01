# Agent (`cmd/agent`)

The agent runs on each VPN node. It connects to the API via gRPC and runs three concurrent subsystems.

## Goroutine Architecture

```
main()
  ├── go runCommandStream()     — bidirectional gRPC for peer management
  ├── go dnsCollector.run()     — buffered flush loop for DNS queries
  ├── go dnsCollector.tailer()  — tails CoreDNS Docker logs
  └── metricsCollector.run()    — blocks on ticker, reports WG stats (main goroutine)
```

## Metrics Collector

Polls WireGuard kernel state via `wgctrl` on a ticker (default 60s).

- Calls `wgSvc.ListPeers()` each tick
- Computes rx/tx byte **deltas** from previous snapshot (`mc.prev` map)
- Skips first observation per peer (baseline) and counter resets
- Opens a client-streaming RPC (`ReportRawWgStat`), sends one message per peer, then `CloseAndRecv()`

## DNS Collector

Tails CoreDNS container logs and batches DNS query events for gRPC delivery.

### Flow

```
[tailer goroutine]                    [run goroutine]
docker logs -f (via Docker SDK)       select {
  │                                     case q := <-dc.queries:
  ├── parse line → DNSQuery               append to batch
  ├── dc.Ingest(q) ──────────────►        if batch full → flush("batch_full")
  │   (buffered chan, drop on full)     case <-ticker.C:
  └── update dc.lastSeen                  flush("interval")
                                        case <-ctx.Done():
                                           flush("shutdown")
                                        }
```

### Buffered Channel Pattern

- Channel size = 256 (also the max batch size)
- `Ingest()` uses `select` with `default` — drops events if buffer is full (never blocks tailer)
- Flush triggers: **batch full** or **timer** (10s interval) or **shutdown**
- Flush calls unary RPC `ReportRawDnsQuery` with the full batch

### Docker Log Tailing

- Uses Docker SDK (`github.com/docker/docker/client`), not `exec`
- `ContainerLogs` with `Follow: true` streams live logs
- `stdcopy.StdCopy` demuxes Docker's multiplexed stdout/stderr stream via `io.Pipe`
- `parseDnsLog` matches CoreDNS log plugin format via regex
- On reconnect, `Since` is set to `lastSeen.Unix()+1` to avoid replaying old logs
- `lastSeen` is in-memory only — agent restart replays all container logs (acceptable at current scale)

### CoreDNS Log Format

The regex expects the standard CoreDNS `log` plugin output:

```
[INFO] CLIENT:PORT - ID "QTYPE CLASS QNAME PROTO SIZE DO BUFSIZE" RCODE FLAGS RSIZE DURATION
```

Example:
```
[INFO] 10.0.0.2:52384 - 1 "A IN google.com. udp 29 false 512" NOERROR qr,rd,ra 60 0.001s
```

## Command Stream

Long-lived bidirectional gRPC stream for peer management. See `docs/CommandStream.md`.

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `ENDPOINT_ID` | yes | — | VPN endpoint ID (int64) |
| `WG_IFACE` | yes | — | WireGuard interface name (e.g. `wg0`) |
| `WG_SERVER_PUBKEY` | yes | — | Server's WireGuard public key |
| `WG_SERVER_ENDPOINT` | yes | — | Server's public IP:port for peer configs |
| `GRPC_ADDR` | no | `localhost:50051` | API gRPC address |
| `GRPC_CERT_FILE` | no | — | Client cert for mTLS |
| `GRPC_KEY_FILE` | no | — | Client key for mTLS |
| `GRPC_CA_FILE` | no | — | CA cert for mTLS |
| `COLLECT_INTERVAL` | no | `60s` | Metrics collection interval |
| `LOG_LEVEL` | no | `info` | debug, info, warn, error |
| `LOG_FILE` | no | — | Log file path (also logs to stdout) |
| `APP_ENV` | no | — | Set to `production` for JSON log output |
