#!/usr/bin/env bash
# Build a TLS server chain with leaf + intermediate only (no root/cross-sign extras).
# Certbot fullchain.pem may include additional cross-signed roots that break some clients.
set -euo pipefail

CERT_NAME="${CERT_NAME:-ai-arena-vietnam.uet.edu.vn}"
LE_DIR="/etc/letsencrypt/live/${CERT_NAME}"
OUT_DIR="/etc/nginx/ssl"
OUT_FILE="${OUT_FILE:-${OUT_DIR}/ai-arena-tls-fullchain.pem}"
# Leaf + YE2 + ISRG Root YE cross-sign (exclude root CA from fullchain tail).
CHAIN_CERTS="${CHAIN_CERTS:-3}"

if [[ ! -f "${LE_DIR}/fullchain.pem" ]]; then
  echo "Missing ${LE_DIR}/fullchain.pem" >&2
  exit 1
fi

sudo mkdir -p "${OUT_DIR}"
sudo awk -v max="${CHAIN_CERTS}" '
  /BEGIN CERTIFICATE/ { n++ }
  n > 0 && n <= max { print }
' "${LE_DIR}/fullchain.pem" | sudo tee "${OUT_FILE}" >/dev/null
sudo chmod 644 "${OUT_FILE}"

echo "Wrote ${OUT_FILE} with ${CHAIN_CERTS} certificate(s)"
sudo openssl crl2pkcs7 -nocrl -certfile "${OUT_FILE}" 2>/dev/null | openssl pkcs7 -print_certs -noout | grep subject=

echo "Run after certbot renew: sudo systemctl reload nginx"
