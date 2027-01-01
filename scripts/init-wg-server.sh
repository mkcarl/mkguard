#!/usr/bin/env bash
set -euo pipefail

# ---------------------------------------------------------------------------
# WireGuard server initialisation script
# Run as root on the agent host (Debian).
# Safe to re-run: skips steps that are already done.
# ---------------------------------------------------------------------------

WG_IFACE="${WG_IFACE:-wg0}"
WG_PORT="${WG_PORT:-51820}"
WG_ADDR="${WG_ADDR:-10.0.0.1/24}"
WG_CONF="/etc/wireguard/${WG_IFACE}.conf"

# ---------------------------------------------------------------------------

if [[ $EUID -ne 0 ]]; then
    echo "error: run as root (sudo $0)" >&2
    exit 1
fi

echo "==> Installing wireguard-tools..."
apt-get update -qq
apt-get install -y -qq wireguard-tools

echo "==> Loading wireguard kernel module..."
modprobe wireguard

echo "==> Enabling IP forwarding..."
if ! grep -q "^net.ipv4.ip_forward=1" /etc/sysctl.conf; then
    echo "net.ipv4.ip_forward=1" >> /etc/sysctl.conf
fi
sysctl -qp

echo "==> Generating keypair..."
mkdir -p /etc/wireguard
chmod 700 /etc/wireguard

if [[ -f /etc/wireguard/server.key ]]; then
    echo "    server.key already exists, skipping key generation"
else
    wg genkey | tee /etc/wireguard/server.key | wg pubkey > /etc/wireguard/server.pub
    chmod 600 /etc/wireguard/server.key
    echo "    keypair generated"
fi

SERVER_PRIVKEY=$(cat /etc/wireguard/server.key)
SERVER_PUBKEY=$(cat /etc/wireguard/server.pub)

echo "==> Writing ${WG_CONF}..."
if [[ -f "$WG_CONF" ]]; then
    echo "    ${WG_CONF} already exists, skipping"
else
    cat > "$WG_CONF" <<EOF
[Interface]
PrivateKey = ${SERVER_PRIVKEY}
Address = ${WG_ADDR}
ListenPort = ${WG_PORT}
PostUp   = iptables -t nat -A POSTROUTING -o $(ip route | awk '/^default/{print $5; exit}') -j MASQUERADE
PreDown  = iptables -t nat -D POSTROUTING -o $(ip route | awk '/^default/{print $5; exit}') -j MASQUERADE
EOF
    chmod 600 "$WG_CONF"
    echo "    config written"
fi

echo "==> Bringing up ${WG_IFACE}..."
if ip link show "$WG_IFACE" &>/dev/null; then
    echo "    ${WG_IFACE} already up, skipping"
else
    wg-quick up "$WG_IFACE"
fi

echo "==> Enabling wg-quick@${WG_IFACE} on boot..."
systemctl enable "wg-quick@${WG_IFACE}"

echo ""
echo "==> Done."
echo ""
echo "    Interface : ${WG_IFACE}"
echo "    Address   : ${WG_ADDR}"
echo "    Port      : ${WG_PORT}"
echo "    Public key: ${SERVER_PUBKEY}"
echo ""
echo "    Add this to your .env:"
echo "    WG_SERVER_PUBKEY=${SERVER_PUBKEY}"
echo "    WG_SERVER_ENDPOINT=<your-server-ip-or-hostname>:${WG_PORT}"
