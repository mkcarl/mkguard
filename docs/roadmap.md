# Data Engineering Pipeline Roadmap

## Current State (Complete)

Real-time data collection pipeline shipping VPN metrics and DNS queries to ClickHouse.

- Go agent collects WireGuard stats (wgctrl) and DNS queries (CoreDNS log tailing)
- gRPC transport (client streaming for WG stats, unary for DNS batches)
- Peer resolver enriches raw events with user/peer/device identity
- Raw events stored in ClickHouse (`raw_wg_peer_stat`, `raw_dns_queries`)

---

## Phase 1: Transform Layer (dbt + ClickHouse)

Set up dbt with the ClickHouse adapter to transform raw data into analytical models.

### Staging Models
- `stg_wg_peer_stat` — clean/cast raw WG stats, filter bad data
- `stg_dns_queries` — normalize domain names, filter noise (e.g. internal DNS)

### Intermediate Models
- `int_traffic_hourly` — per-user hourly bandwidth rollups
- `int_dns_hourly` — per-user hourly DNS aggregates (query count, unique domains, NXDOMAIN rate)

### Mart Models
- `mart_traffic_daily` — daily bandwidth per user with rolling averages
- `mart_traffic_monthly` — monthly summaries
- `mart_top_domains` — most queried domains per user per day
- `mart_dns_overview` — query type distribution, error rates, avg latency per user
- `mart_peer_activity` — online/offline status derived from last handshake age

### dbt Tests
- Not-null and uniqueness constraints on key columns
- Accepted values for `query_type`, `response_code`
- Custom test: no negative byte deltas in traffic models

### Deliverables
- [ ] `dbt init` project in repo (`dbt/` directory)
- [ ] Staging, intermediate, and mart models
- [ ] `dbt test` passing
- [ ] `dbt docs generate` with lineage graph

---

## Phase 2: Visualization (Grafana)

Connect Grafana to ClickHouse and build dashboards on mart tables.

### Dashboards
- **User Traffic** — bandwidth over time (hourly/daily), per-user breakdown
- **DNS Analytics** — top domains, query types, NXDOMAIN rates, latency distribution
- **Peer Health** — online/offline status, last handshake age, connection uptime
- **Pipeline Health** — insert rates, data freshness, row counts over time

### Deliverables
- [ ] Grafana instance (Docker)
- [ ] ClickHouse datasource configured
- [ ] 3-4 dashboards with meaningful panels
- [ ] Grafana dashboards exported as JSON in repo

---

## Phase 3: Containerization (Docker Compose)

Package the full pipeline so anyone can run it locally.

### Services
- ClickHouse
- Grafana (with provisioned datasources + dashboards)
- dbt (run as a one-shot container or sidecar)
- Airflow (added in Phase 4)

### Deliverables
- [ ] `docker-compose.yml` at repo root
- [ ] ClickHouse init scripts (create raw tables + any seed data)
- [ ] Grafana provisioning (datasource + dashboard JSON)
- [ ] README with setup instructions

---

## Phase 4: Orchestration (Airflow)

Schedule and monitor dbt runs and downstream tasks.

### DAGs
- **dbt_run** — scheduled dbt build (e.g. every hour)
  - Task 1: `dbt run` (transform)
  - Task 2: `dbt test` (validate)
  - Task 3: anomaly detection job (Phase 5)
- **data_quality_check** — daily freshness and volume checks
  - Alert if no new rows in raw tables for >2x collection interval
  - Alert if row counts drop unexpectedly

### Deliverables
- [ ] Airflow in Docker Compose
- [ ] DAG definitions in repo (`airflow/dags/`)
- [ ] Basic alerting (log or Slack webhook on failure)
- [ ] Airflow web UI accessible locally

---

## Phase 5: Anomaly Detection (Python + scikit-learn)

ML-based anomaly detection on VPN traffic and DNS patterns.

### Features (computed by dbt marts)
- `rx_total`, `tx_total` per user per hour
- `query_count`, `unique_domains`, `nxdomain_rate` per user per hour
- `avg_query_name_length` (DNS tunneling signal)
- `new_domain_count` (domains not seen in prior 7 days)

### Models
- **Isolation Forest** on traffic + DNS feature vectors
  - Per-user or global, depending on data volume
  - `contamination` tuned to flag top ~5% as anomalous
- **Z-score / rolling stats** as a simpler baseline for comparison

### Detection Targets
- Bandwidth spikes (compromised device, large transfers)
- High NXDOMAIN rate (DGA malware pattern)
- DNS tunneling (long subdomains, high query volume to single domain)
- Unusual activity hours

### Pipeline Integration
- Airflow runs anomaly scoring after dbt completes
- Results written to `anomaly_flags` table in ClickHouse
- Grafana dashboard highlights anomalous periods
- Optional: alert on high-confidence anomalies

### Deliverables
- [ ] Python scoring script (`pipeline/anomaly/`)
- [ ] Isolation Forest trained on feature mart
- [ ] `anomaly_flags` table in ClickHouse
- [ ] Grafana panel showing anomalies overlaid on traffic/DNS charts
- [ ] Airflow task integrated into dbt DAG

---

## Phase 6: CI/CD for dbt

Treat SQL transforms as code with automated validation.

### GitHub Actions
- On PR: `dbt build --dry-run` + `dbt test` against a dev ClickHouse
- On merge to main: deploy updated models

### Deliverables
- [ ] `.github/workflows/dbt.yml`
- [ ] Dev/prod ClickHouse target profiles

---

## Stretch Goals

| Goal | Value |
|------|-------|
| Kafka/Redpanda between agent and ClickHouse | Shows batch vs streaming tradeoffs |
| Terraform for Vultr infra | Infrastructure as code |
| Great Expectations / Soda | Dedicated data quality framework |
| ClickHouse query performance dashboard | Operational awareness |
| Frontend integration | API endpoints serving mart data to portal/admin |

---

## Recommended Build Order

```
Phase 1 (dbt)  -->  Phase 2 (Grafana)  -->  Phase 3 (Docker Compose)
                                                     |
                                                     v
                                             Phase 4 (Airflow)
                                                     |
                                                     v
                                             Phase 5 (Anomaly Detection)
                                                     |
                                                     v
                                             Phase 6 (CI/CD)
```

Each phase builds on the previous and produces a demoable result.
