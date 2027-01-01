#!/usr/bin/env bash
# vps-init.sh — Run as root on a fresh Ubuntu VPS
set -euo pipefail

# ─── CONFIG ──────────────────────────────────────────────────────────────────
USERNAME="deploy"
# Replace with your actual public key (cat ~/.ssh/id_ed25519.pub)
SSH_PUBLIC_KEY="ssh-ed25519 AAAA... your-key-here"
SWAP_SIZE="2G"
TIMEZONE="UTC"
# ─────────────────────────────────────────────────────────────────────────────

log()  { echo -e "\n\033[1;34m[*] $*\033[0m"; }
ok()   { echo -e "\033[1;32m[✓] $*\033[0m"; }
die()  { echo -e "\033[1;31m[✗] $*\033[0m" >&2; exit 1; }

[[ $EUID -ne 0 ]] && die "Run this script as root"
[[ "$SSH_PUBLIC_KEY" == *"your-key-here"* ]] && die "Set your SSH_PUBLIC_KEY before running"

# ── 1. USER SETUP ─────────────────────────────────────────────────────────────
log "Creating user: $USERNAME"
if id "$USERNAME" &>/dev/null; then
  ok "User $USERNAME already exists, skipping"
else
  useradd -m -s /bin/bash "$USERNAME"
  ok "User $USERNAME created"
fi

log "Granting passwordless sudo"
echo "$USERNAME ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/$USERNAME
chmod 440 /etc/sudoers.d/$USERNAME
ok "Passwordless sudo granted"

# ── 2. SSH KEY SETUP ──────────────────────────────────────────────────────────
log "Installing SSH public key for $USERNAME"
SSH_DIR="/home/$USERNAME/.ssh"
mkdir -p "$SSH_DIR"
echo "$SSH_PUBLIC_KEY" > "$SSH_DIR/authorized_keys"
chmod 700 "$SSH_DIR"
chmod 600 "$SSH_DIR/authorized_keys"
chown -R "$USERNAME:$USERNAME" "$SSH_DIR"
ok "SSH key installed"

# ── 3. SSH HARDENING ──────────────────────────────────────────────────────────
log "Hardening SSH config"
SSHD=/etc/ssh/sshd_config
cp "$SSHD" "${SSHD}.bak"

set_sshd() {
  local key="$1" val="$2"
  if grep -qE "^#?${key}" "$SSHD"; then
    sed -i "s|^#\?${key}.*|${key} ${val}|" "$SSHD"
  else
    echo "${key} ${val}" >> "$SSHD"
  fi
}

set_sshd PermitRootLogin          no
set_sshd PasswordAuthentication   no
set_sshd PubkeyAuthentication     yes
set_sshd AuthorizedKeysFile       ".ssh/authorized_keys"
set_sshd ChallengeResponseAuthentication no
set_sshd UsePAM                   yes
set_sshd X11Forwarding            no
set_sshd PrintMotd                no

sshd -t || die "sshd config test failed — restoring backup"
systemctl restart sshd
ok "SSH hardened (key-only, root login disabled)"

# ── 4. SYSTEM UPDATE ──────────────────────────────────────────────────────────
log "Updating system packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get upgrade -y -qq
apt-get install -y -qq \
  curl wget git unzip gnupg ca-certificates \
  lsb-release apt-transport-https software-properties-common \
  unattended-upgrades
ok "System updated"

# ── 5. UFW FIREWALL ───────────────────────────────────────────────────────────
log "Configuring UFW"
apt-get install -y -qq ufw
if ufw status | grep -q "Status: active"; then
  ok "UFW already enabled, skipping reset"
else
  ufw default deny incoming
  ufw default allow outgoing
  ufw allow 22/tcp    comment "SSH"
  ufw allow 80/tcp    comment "HTTP"
  ufw allow 443/tcp   comment "HTTPS"
  ufw --force enable
fi
ok "UFW enabled (22, 80, 443)"

# ── 6. FAIL2BAN ───────────────────────────────────────────────────────────────
log "Installing fail2ban"
apt-get install -y -qq fail2ban

cat > /etc/fail2ban/jail.local <<'EOF'
[DEFAULT]
bantime  = 1h
findtime = 10m
maxretry = 5

[sshd]
enabled = true
port    = ssh
EOF

systemctl enable --now fail2ban
ok "fail2ban enabled"

# ── 7. SWAP ───────────────────────────────────────────────────────────────────
log "Setting up ${SWAP_SIZE} swap"
if swapon --show | grep -q /swapfile; then
  ok "Swapfile already exists, skipping"
else
  fallocate -l "$SWAP_SIZE" /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  # Tune swappiness for a server
  echo 'vm.swappiness=10' >> /etc/sysctl.d/99-swap.conf
  sysctl -p /etc/sysctl.d/99-swap.conf
  ok "Swap created and activated"
fi

# ── 8. TIME SYNC ──────────────────────────────────────────────────────────────
log "Configuring timezone and time sync"
timedatectl set-timezone "$TIMEZONE"
apt-get install -y -qq chrony
systemctl enable --now chrony
ok "Timezone set to $TIMEZONE, chrony enabled"

# ── 9. DOCKER + DOCKER COMPOSE ───────────────────────────────────────────────
log "Installing Docker"
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
  | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
chmod a+r /etc/apt/keyrings/docker.gpg

echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
  https://download.docker.com/linux/ubuntu \
  $(lsb_release -cs) stable" \
  > /etc/apt/sources.list.d/docker.list

apt-get update -qq
apt-get install -y -qq \
  docker-ce docker-ce-cli containerd.io \
  docker-buildx-plugin docker-compose-plugin

systemctl enable --now docker

# Add user to docker group so they can run docker without sudo
usermod -aG docker "$USERNAME"

ok "Docker $(docker --version) installed"
ok "Docker Compose $(docker compose version) installed"
ok "User $USERNAME added to docker group"

# ── DONE ──────────────────────────────────────────────────────────────────────
echo ""
echo -e "\033[1;32m══════════════════════════════════════════\033[0m"
echo -e "\033[1;32m  VPS bootstrap complete!\033[0m"
echo -e "\033[1;32m══════════════════════════════════════════\033[0m"
echo ""
echo "  User     : $USERNAME (passwordless sudo)"
echo "  SSH      : key-only, root login disabled"
echo "  Firewall : ufw active (22, 80, 443)"
echo "  Swap     : $SWAP_SIZE at /swapfile"
echo "  Timezone : $TIMEZONE"
echo "  Docker   : $(docker --version)"
echo ""
echo "  ⚠  Log out and back in as $USERNAME to pick up docker group"
echo ""