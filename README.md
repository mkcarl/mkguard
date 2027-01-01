# mkguard

> **Archived — disbanded VPS.** The VPS and home-server infrastructure that ran this deployment have been decommissioned. This repository is preserved as a read-only reference for the Go/gRPC WireGuard control plane, node agent, CoreDNS query logging, and ClickHouse metrics pipeline.

VPN metrics data pipeline for a self-hosted WireGuard node. Collects per-peer traffic stats, processes them through a pipeline, and visualises the results.

**Stack:** Go (Gin, gRPC) · React 19 + Vite · Supabase (PostgreSQL + Auth) · WireGuard

---

## Architecture

```
Browser ──► API (Hetzner VPS :8080)
                │  gRPC CommandStream (mTLS)
                ▼
           Agent (home server)
                │
                ▼
           WireGuard (wg0)
```

- **API** (`cmd/api`) — HTTP REST + gRPC server. Manages peers in PostgreSQL, pushes WireGuard commands to the agent.
- **Agent** (`cmd/agent`) — runs on the WireGuard host. Connects to the API via a long-lived gRPC stream, executes peer add/remove commands via `wgctrl`.

---

## Local development

**Prerequisites:** Go 1.25+, Node 20+, pnpm, Docker (for proto codegen)

```bash
cp .env.example .env   # fill in DATABASE_URL, SUPABASE_URL
make dev               # API :8080 + portal :5173 + admin :5174
make dev-agent         # agent (separate terminal, requires ENDPOINT_ID + WG_IFACE)
```

---

## Deployment — agent

The agent runs as a systemd service on the machine hosting WireGuard.

### First-time setup

**1. Generate mTLS certificates** (on your local machine)

```bash
SERVER_NAME=vpn.example.com make gen-certs
# certs/ now contains: ca.crt, server.crt/key, agent.crt/key
```

**2. Install the systemd service** on the agent host

```bash
# Creates mkguard user, /opt/mkguard/, enables mkguard-agent.service
make install-agent-service
```

**3. Copy certs to the agent host**

```bash
make install-agent-certs NAME=agent
# Installs to /opt/mkguard/certs/ with correct permissions
```

**4. Create `/opt/mkguard/.env`** on the agent host

```bash
ssh user@homeserver "sudo nano /opt/mkguard/.env"
```

Minimum required (see `.env.example` for all options):

```env
ENDPOINT_ID=1
WG_IFACE=wg0
WG_SERVER_PUBKEY=<output of: wg show wg0 public-key>
WG_SERVER_ENDPOINT=vpn.example.com:51820
GRPC_ADDR=vpn.example.com:50051
GRPC_CERT_FILE=/opt/mkguard/certs/agent.crt
GRPC_KEY_FILE=/opt/mkguard/certs/agent.key
GRPC_CA_FILE=/opt/mkguard/certs/ca.crt
```

**5. Deploy the binary and start**

```bash
make deploy-agent
```

### Ongoing deploys

```bash
make deploy-agent   # cross-compiles, copies binary, restarts service
```

### Adding a second agent

```bash
# Sign a new client cert and deploy it in one step
make sign-install-agent NAME=homeserver2
# Then SSH in and set up /opt/mkguard/.env on that host
# Then: make deploy-agent AGENT_SSH_TARGET=user@homeserver2
```

### Renewing certs

```bash
# Server cert (re-signs against existing CA, CA is preserved)
make gen-certs
make install-server-certs

# Agent cert
make sign-install-agent NAME=agent
```

---

## Deployment — API (VPS)

Copy server certs to the VPS:

```bash
make install-server-certs
```

Set `GRPC_CERT_FILE`, `GRPC_KEY_FILE`, `GRPC_CA_FILE` in the API's environment alongside `DATABASE_URL` and `SUPABASE_URL`. A systemd unit for the API will be added here when the VPS deployment is formalised.

---

## Make targets

| Target | Description |
|--------|-------------|
| `make dev` | Run API + portal + admin concurrently |
| `make build` | Build all binaries and frontend |
| `make proto-gen` | Regenerate gRPC stubs from proto (requires Docker) |
| `make gen-certs` | Generate CA + server + agent certs |
| `make sign-agent NAME=x` | Sign a new agent cert with the existing CA |
| `make install-agent-service` | One-time systemd + user setup on agent host |
| `make install-agent-certs NAME=x` | Copy certs to agent host |
| `make sign-install-agent NAME=x` | Sign + install in one step |
| `make deploy-agent` | Build linux binary, copy to agent host, restart service |
| `make install-server-certs` | Copy server certs to VPS |
| `make test-wgservice-remote` | Run WireGuard integration tests on agent host |
