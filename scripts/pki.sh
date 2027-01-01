#!/usr/bin/env bash
# PKI management — CA, server cert, and agent client certs.
#
# Usage:
#   bash scripts/pki.sh ca                  # generate CA (idempotent)
#   bash scripts/pki.sh server              # sign server cert (SERVER_NAME, SERVER_IP env vars)
#   bash scripts/pki.sh agent <name>        # sign agent client cert
#
# Output: certs/

set -euo pipefail

CERTS_DIR=${CERTS_DIR:-certs}
CMD=${1:-}

log() { echo -e "\n[pki] $*"; }
die() { echo "[pki] error: $*" >&2; exit 1; }

mkdir -p "$CERTS_DIR"

case "$CMD" in

  ca)
    if [[ -f "$CERTS_DIR/ca.key" ]]; then
      log "CA already exists — skipping (delete $CERTS_DIR/ca.key to regenerate)"
      exit 0
    fi
    openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 \
      -keyout "$CERTS_DIR/ca.key" -out "$CERTS_DIR/ca.crt" \
      -days 3650 -nodes -subj "/CN=mkguard-ca"
    log "CA generated: $CERTS_DIR/ca.crt (valid 10 years)"
    ;;

  server)
    [[ -f "$CERTS_DIR/ca.key" ]] || die "CA not found at $CERTS_DIR/ca.key — run: bash scripts/pki.sh ca"
    SERVER_NAME=${SERVER_NAME:-localhost}
    SERVER_IP=${SERVER_IP:-}

    IFS=',' read -ra DNS_NAMES <<< "$SERVER_NAME"
    CN="${DNS_NAMES[0]}"

    SAN="DNS:localhost"
    for name in "${DNS_NAMES[@]}"; do
      [[ "$name" == "localhost" ]] && continue
      SAN="$SAN,DNS:$name"
    done

    SAN="$SAN,IP:127.0.0.1"
    if [[ -n "$SERVER_IP" ]]; then
      IFS=',' read -ra IP_LIST <<< "$SERVER_IP"
      for ip in "${IP_LIST[@]}"; do
        [[ "$ip" == "127.0.0.1" ]] && continue
        SAN="$SAN,IP:$ip"
      done
    fi

    openssl req -newkey ec -pkeyopt ec_paramgen_curve:P-256 \
      -keyout "$CERTS_DIR/server.key" -out "$CERTS_DIR/server.csr" \
      -nodes -subj "/CN=$CN"
    openssl x509 -req -in "$CERTS_DIR/server.csr" \
      -CA "$CERTS_DIR/ca.crt" -CAkey "$CERTS_DIR/ca.key" -CAcreateserial \
      -out "$CERTS_DIR/server.crt" -days 730 \
      -extfile <(printf "subjectAltName=%s" "$SAN")
    rm -f "$CERTS_DIR/server.csr" "$CERTS_DIR"/*.srl

    log "Signed: $CERTS_DIR/server.crt (valid 2 years)"
    log "SAN:    $SAN"
    ;;

  agent)
    NAME=${2:-}
    [[ -n "$NAME" ]] || die "agent name required — e.g. bash scripts/pki.sh agent homeserver2"
    [[ -f "$CERTS_DIR/ca.key" ]] || die "CA not found at $CERTS_DIR/ca.key — run: bash scripts/pki.sh ca"

    openssl req -newkey ec -pkeyopt ec_paramgen_curve:P-256 \
      -keyout "$CERTS_DIR/$NAME.key" -out "$CERTS_DIR/$NAME.csr" \
      -nodes -subj "/CN=mkguard-$NAME"
    openssl x509 -req -in "$CERTS_DIR/$NAME.csr" \
      -CA "$CERTS_DIR/ca.crt" -CAkey "$CERTS_DIR/ca.key" -CAcreateserial \
      -out "$CERTS_DIR/$NAME.crt" -days 730
    rm -f "$CERTS_DIR/$NAME.csr" "$CERTS_DIR"/*.srl

    log "Signed: $CERTS_DIR/$NAME.crt (valid 2 years)"
    ;;

  *)
    echo "Usage: bash scripts/pki.sh <ca|server|agent <name>>" >&2
    exit 1
    ;;
esac
