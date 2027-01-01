.PHONY: dev dev-api dev-agent dev-portal dev-admin proto-gen proto-lint test-wgservice-remote \
        setup-vps init-wg-server \
        pki-ca pki-server pki-agent \
        agent-init agent-certs agent-build agent-cloudflared agent-restart setup-agent deploy-agent \
        deploy-init deploy-certs-renew deploy-build deploy-restart setup deploy

ENV_FILE ?= .env
-include $(ENV_FILE)
export

dev:
	@trap 'kill 0' SIGINT; \
	$(MAKE) dev-api & \
	$(MAKE) dev-portal & \
	MOCK_AGENT=true $(MAKE) dev-admin & \
	wait

dev-api:
	MOCK_AGENT=true go run ./cmd/api

dev-agent:
	go run ./cmd/agent

dev-portal:
	pnpm dev:portal --host

dev-admin:
	pnpm dev:admin

proto-gen:
	mkdir -p gen/go
	docker run --rm \
		-v "$(CURDIR):/workspace" \
		-w /workspace \
		--user "$$(id -u):$$(id -g)" \
		-e HOME=/tmp \
		bufbuild/buf generate

test-wgservice-remote:
	@test -n "$(WG_TEST_TARGET)" || (echo "WG_TEST_TARGET not set in .env"; exit 1)
	GOOS=linux GOARCH=amd64 go test -c -tags integration -o /tmp/wgservice.test ./internal/wgservice/
	ssh $(WG_TEST_TARGET) "mkdir -p ~/tmp"
	scp /tmp/wgservice.test $(WG_TEST_TARGET):~/tmp/wgservice.test
	ssh $(WG_TEST_TARGET) "chmod +x ~/tmp/wgservice.test"
	ssh -tt $(WG_TEST_TARGET) 'sudo sh -c "$$HOME/tmp/wgservice.test -test.v -test.run $(or $(TEST),.)"'

setup-vps:
	@test -n "$(DEPLOYMENT_TARGET)" || (echo "DEPLOYMENT_TARGET not set in .env"; exit 1)
	scp scripts/vps-setup.sh $(DEPLOYMENT_TARGET):/tmp/vps-setup.sh
	ssh -tt $(DEPLOYMENT_TARGET) "chmod +x /tmp/vps-setup.sh && sudo /tmp/vps-setup.sh"

init-wg-server:
	@test -n "$(DEPLOYMENT_TARGET)" || (echo "DEPLOYMENT_TARGET not set in .env"; exit 1)
	ssh $(DEPLOYMENT_TARGET) "mkdir -p ~/tmp"
	scp scripts/init-wg-server.sh $(DEPLOYMENT_TARGET):~/tmp/init-wg-server.sh
	ssh -tt $(DEPLOYMENT_TARGET) "chmod +x ~/tmp/init-wg-server.sh && sudo ~/tmp/init-wg-server.sh"

# ── PKI ───────────────────────────────────────────────────────────────────────

pki-ca:
	bash scripts/pki.sh ca

# Usage: make pki-server GRPC_SERVER_NAME=api.example.com GRPC_SERVER_IP=1.2.3.4
pki-server:
	@test -n "$(GRPC_SERVER_NAME)" || (echo "GRPC_SERVER_NAME not set — e.g. make pki-server GRPC_SERVER_NAME=api.example.com"; exit 1)
	SERVER_NAME=$(GRPC_SERVER_NAME) SERVER_IP=$(GRPC_SERVER_IP) bash scripts/pki.sh server

# Usage: make pki-agent AGENT_NAME=homeserver2
pki-agent:
	@test -n "$(AGENT_NAME)" || (echo "AGENT_NAME not set — e.g. make pki-agent AGENT_NAME=homeserver2"; exit 1)
	bash scripts/pki.sh agent $(AGENT_NAME)

# ── Agent deployment ──────────────────────────────────────────────────────────
# Usage: make setup-agent  AGENT_TARGET=user@host AGENT_NAME=myagent   (first time)
#        make deploy-agent AGENT_TARGET=user@host                       (routine update)

# Step 1: create mkguard user, directory structure, install systemd unit, seed .env, and start CoreDNS (idempotent)
agent-init:
	@test -n "$(AGENT_TARGET)" || (echo "AGENT_TARGET not set"; exit 1)
	@test -n "$(AGENT_NAME)"   || (echo "AGENT_NAME not set — e.g. make agent-init AGENT_NAME=myagent"; exit 1)
	scp deploy/mkguard-agent.service $(AGENT_TARGET):/tmp/mkguard-agent.service
	scp deploy/docker-compose.agent.yml deploy/Corefile $(AGENT_TARGET):/tmp/
	ssh -tt $(AGENT_TARGET) "sudo bash -c '\
		id mkguard &>/dev/null || useradd --system --no-create-home --shell /usr/sbin/nologin mkguard; \
		mkdir -p /opt/mkguard/agent/certs /opt/mkguard/agent/logs; \
		chown -R mkguard:mkguard /opt/mkguard/agent; \
		cp /tmp/mkguard-agent.service /etc/systemd/system/mkguard-agent.service; \
		systemctl daemon-reload; \
		systemctl enable mkguard-agent; \
		if [ ! -f /opt/mkguard/agent/.env ]; then \
			printf \"\
ENDPOINT_ID=\n\
WG_IFACE=wg0\n\
WG_SERVER_PUBKEY=\n\
WG_SERVER_ENDPOINT=\n\
GRPC_ADDR=grpc.mkguard.example.com:50222\n\
GRPC_CERT_FILE=/opt/mkguard/agent/certs/$(AGENT_NAME).crt\n\
GRPC_KEY_FILE=/opt/mkguard/agent/certs/$(AGENT_NAME).key\n\
GRPC_CA_FILE=/opt/mkguard/agent/certs/ca.crt\n\
LOG_LEVEL=info\n\
APP_ENV=production\n\" > /opt/mkguard/agent/.env; \
			chown mkguard:mkguard /opt/mkguard/agent/.env; \
			chmod 600 /opt/mkguard/agent/.env; \
			echo \"Seeded /opt/mkguard/agent/.env — fill in required values before starting\"; \
		else \
			echo \"/opt/mkguard/agent/.env already exists, skipping\"; \
		fi; \
		mkdir -p /opt/mkguard/coredns; \
		mv /tmp/Corefile /opt/mkguard/coredns/Corefile; \
		mv /tmp/docker-compose.agent.yml /opt/mkguard/docker-compose.agent.yml; \
		cd /opt/mkguard && docker compose -f docker-compose.agent.yml up -d \
	'"

# Step 2: sign cert locally and push to agent host (always overwrites certs)
agent-certs:
	@test -n "$(AGENT_TARGET)" || (echo "AGENT_TARGET not set"; exit 1)
	@test -n "$(AGENT_NAME)"   || (echo "AGENT_NAME not set — e.g. make agent-certs AGENT_NAME=myagent"; exit 1)
	bash scripts/pki.sh agent $(AGENT_NAME)
	scp certs/ca.crt certs/$(AGENT_NAME).crt certs/$(AGENT_NAME).key $(AGENT_TARGET):/tmp/
	ssh -tt $(AGENT_TARGET) "sudo bash -c '\
		mkdir -p /opt/mkguard/agent/certs; \
		mv /tmp/ca.crt /tmp/$(AGENT_NAME).crt /tmp/$(AGENT_NAME).key /opt/mkguard/agent/certs/; \
		chmod 644 /opt/mkguard/agent/certs/ca.crt /opt/mkguard/agent/certs/$(AGENT_NAME).crt; \
		chmod 600 /opt/mkguard/agent/certs/$(AGENT_NAME).key; \
		chown mkguard:mkguard /opt/mkguard/agent/certs/* \
	'"

# Step 3: cross-compile and copy binary to agent host (always overwrites binary)
agent-build:
	@test -n "$(AGENT_TARGET)" || (echo "AGENT_TARGET not set"; exit 1)
	GOOS=linux GOARCH=amd64 go build -o bin/agent-linux ./cmd/agent
	scp bin/agent-linux $(AGENT_TARGET):/tmp/mkguard-agent-new
	ssh -tt $(AGENT_TARGET) "sudo bash -c '\
		mkdir -p /opt/mkguard/agent; \
		mv /tmp/mkguard-agent-new /opt/mkguard/agent/agent; \
		chmod +x /opt/mkguard/agent/agent \
	'"

# Step 4: install cloudflared and set up systemd access tcp service (idempotent)
# Proxies agent's gRPC traffic through CF Access to the homeserver.
# The agent connects to 127.0.0.1:50051 locally; cloudflared forwards it to CLOUDFLARED_HOSTNAME.
agent-cloudflared:
	@test -n "$(AGENT_TARGET)"          || (echo "AGENT_TARGET not set"; exit 1)
	@test -n "$(CLOUDFLARED_GRPC_HOSTNAME)"  || (echo "CLOUDFLARED_GRPC_HOSTNAME not set — e.g. grpc-mkguard.example.com"; exit 1)
	@test -n "$(CLOUDFLARED_ID)"        || (echo "CLOUDFLARED_ID not set"; exit 1)
	@test -n "$(CLOUDFLARED_SECRET)"    || (echo "CLOUDFLARED_SECRET not set"; exit 1)
	ssh -tt $(AGENT_TARGET) "sudo bash -c '\
		if ! command -v cloudflared &>/dev/null; then \
			curl -fsSL -o /tmp/cloudflared https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64; \
			install -o root -g root -m 0755 /tmp/cloudflared /usr/local/bin/cloudflared; \
			rm /tmp/cloudflared; \
		fi; \
		printf \"[Unit]\nDescription=Cloudflare Access TCP proxy (mkguard gRPC)\nAfter=network-online.target\nWants=network-online.target\n\n[Service]\nType=simple\nExecStart=/usr/local/bin/cloudflared access tcp --hostname $(CLOUDFLARED_GRPC_HOSTNAME) --url 127.0.0.1:50051 --id $(CLOUDFLARED_ID) --secret $(CLOUDFLARED_SECRET)\nRestart=on-failure\nRestartSec=5s\n\n[Install]\nWantedBy=multi-user.target\n\" > /etc/systemd/system/cloudflared-mkguard.service; \
		systemctl daemon-reload; \
		systemctl enable --now cloudflared-mkguard; \
		systemctl status cloudflared-mkguard --no-pager -l; \
		grep -qF "grpc-mkguard.local" /etc/hosts || echo \"127.0.0.1 grpc-mkguard.local\" >> /etc/hosts; \
		echo "Hosts entry: $$(grep grpc-mkguard.local /etc/hosts)" \
	'"

# Step 5: restart service and print status
agent-restart:
	@test -n "$(AGENT_TARGET)" || (echo "AGENT_TARGET not set"; exit 1)
	ssh -tt $(AGENT_TARGET) "sudo systemctl restart mkguard-agent && sudo systemctl status mkguard-agent --no-pager -l"

# First-time setup: init + certs + build + cloudflared + restart
# Usage: make setup-agent AGENT_TARGET=user@host AGENT_NAME=myagent \
#                         CLOUDFLARED_HOSTNAME=grpc-mkguard.example.com \
#                         CLOUDFLARED_ID=<service-token-id> CLOUDFLARED_SECRET=<service-token-secret>
setup-agent: 
	$(MAKE) agent-init agent-certs agent-build agent-cloudflared agent-restart ENV_FILE=$(or .env.prod,$(ENV_FILE))

# Routine update: build + restart only (no cert re-sign)
deploy-agent: 
	$(MAKE) agent-build agent-restart ENV_FILE=$(or .env.prod,$(ENV_FILE))

# ── Unified deployment (API + frontend + nginx) ────────────────────────────────
# TLS is handled by Cloudflare Tunnel — no certbot needed.
# gRPC mTLS certs (deploy-certs-renew, pki-*) are separate — they authenticate agent↔API traffic internally.
# Usage: make setup SERVER_TARGET=user@host GRPC_SERVER_NAME=mkguard.example.com   (first time)
#        make deploy SERVER_TARGET=user@host \
#                    VITE_PORTAL_API_URL=https://mkguard.example.com/api \
#                    VITE_ADMIN_API_URL=https://admin.mkguard.example.com/api       (routine update)

# Step 1: create directory structure, sync compose file, and seed .env (idempotent)
deploy-init:
	@test -n "$(SERVER_TARGET)" || (echo "SERVER_TARGET not set"; exit 1)
	ssh -tt $(SERVER_TARGET) "sudo bash -c '\
		mkdir -p /opt/mkguard/certs \
		         /opt/mkguard/logs/api \
		         /opt/mkguard/logs/nginx; \
		chown -R \$$SUDO_USER /opt/mkguard \
	'"
	scp deploy/docker-compose.prod.yml $(SERVER_TARGET):/opt/mkguard/docker-compose.yml
	@ssh $(SERVER_TARGET) "bash -c '\
		if [ ! -f /opt/mkguard/.env ]; then \
			printf \"DATABASE_URL=\nSUPABASE_URL=\nLOG_LEVEL=info\n\" > /opt/mkguard/.env; \
			chmod 600 /opt/mkguard/.env; \
			echo \"Seeded /opt/mkguard/.env — fill in DATABASE_URL and SUPABASE_URL\"; \
		else \
			echo \"/opt/mkguard/.env already exists, skipping\"; \
		fi \
	'"

# Step 2: sign gRPC server cert locally and push to host for mTLS (always overwrites)
deploy-certs-renew:
	@test -n "$(SERVER_TARGET)"    || (echo "SERVER_TARGET not set"; exit 1)
	@test -n "$(GRPC_SERVER_NAME)" || (echo "GRPC_SERVER_NAME not set — e.g. GRPC_SERVER_NAME=mkguard.example.com"; exit 1)
	$(MAKE) pki-server
	scp certs/ca.crt certs/server.crt certs/server.key $(SERVER_TARGET):/tmp/
	ssh -tt $(SERVER_TARGET) "bash -c '\
		mv /tmp/ca.crt /tmp/server.crt /tmp/server.key /opt/mkguard/certs/; \
		chmod 644 /opt/mkguard/certs/ca.crt /opt/mkguard/certs/server.crt; \
		chmod 600 /opt/mkguard/certs/server.key \
	'"

# Step 3: build both Docker images and ship to host via gzip
deploy-build:
	@test -n "$(SERVER_TARGET)"       || (echo "SERVER_TARGET not set"; exit 1)
	@test -n "$(VITE_PORTAL_API_URL)" || (echo "VITE_PORTAL_API_URL not set — e.g. VITE_PORTAL_API_URL=https://mkguard.example.com/api"; exit 1)
	@test -n "$(VITE_ADMIN_API_URL)"  || (echo "VITE_ADMIN_API_URL not set — e.g. VITE_ADMIN_API_URL=https://admin.mkguard.example.com/api"; exit 1)
	docker build --platform linux/amd64 -f deploy/Dockerfile.api      -t mkguard-api .
	docker build --platform linux/amd64 -f deploy/Dockerfile.frontend -t mkguard-frontend \
		--build-arg VITE_PORTAL_API_URL=$(VITE_PORTAL_API_URL) \
		--build-arg VITE_ADMIN_API_URL=$(VITE_ADMIN_API_URL) \
		--build-arg VITE_SUPABASE_URL=$(VITE_SUPABASE_URL) \
		--build-arg VITE_SUPABASE_ANON_KEY=$(VITE_SUPABASE_ANON_KEY) .
	docker save mkguard-api      | gzip | ssh $(SERVER_TARGET) "docker load"
	docker save mkguard-frontend | gzip | ssh $(SERVER_TARGET) "docker load"

# Step 4: bring up compose stack and print status
deploy-restart:
	@test -n "$(SERVER_TARGET)" || (echo "SERVER_TARGET not set"; exit 1)
	ssh $(SERVER_TARGET) "cd /opt/mkguard && docker compose up -d && docker compose ps"

# First-time setup: init + gRPC certs + build + restart
# Defaults to .env.prod; override with: make setup ENV_FILE=other
setup:
	$(MAKE) deploy-init deploy-certs-renew deploy-build deploy-restart ENV_FILE=$(or .env.prod,$(ENV_FILE))

# Routine update: build + restart only
# Defaults to .env.prod; override with: make deploy ENV_FILE=other
deploy:
	$(MAKE) deploy-build deploy-restart ENV_FILE=$(or .env.prod,$(ENV_FILE))
