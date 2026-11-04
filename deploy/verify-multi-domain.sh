#!/usr/bin/env bash
# Verify three public hostnames (+ www cloud). Run from MacBook after cutover.
set -euo pipefail

DOMAINS=(
  ai-arena-vietnam.cloud
  www.ai-arena-vietnam.cloud
  ai-arena-vietnam.uet.edu.vn
  ai-arena-vietnam.vnu.edu.vn
)
EXPECTED_IP="${EXPECTED_IP:-112.137.129.186}"

pass() { printf 'PASS: %s\n' "$*"; }
fail() { printf 'FAIL: %s\n' "$*"; FAILURES=$((FAILURES + 1)); }
FAILURES=0

check_dns() {
  local d="$1" ip
  ip="$(dig +short A "$d" @8.8.8.8 | head -1)"
  if [[ "$ip" == "$EXPECTED_IP" ]]; then pass "DNS $d → $ip"; return 0; fi
  fail "DNS $d → ${ip:-EMPTY} (expected $EXPECTED_IP)"
  return 1
}

check_https_health() {
  local d="$1"
  local code
  code="$(curl -s -o /dev/null -w '%{http_code}' -m 25 "https://${d}/api/health" || echo 000)"
  if [[ "$code" == "200" ]]; then pass "HTTPS health $d"; return 0; fi
  fail "HTTPS health $d (HTTP $code)"
  return 1
}

check_no_cross_redirect() {
  local d="$1"
  local loc
  loc="$(curl -sI -m 25 "https://${d}/" | awk 'tolower($1)=="location:" {print $2}' | tr -d '\r')"
  if [[ -z "$loc" ]]; then pass "No cross redirect $d /"; return 0; fi
  if [[ "$loc" == *"$d"* ]]; then pass "Redirect stays on $d"; return 0; fi
  fail "$d redirects to $loc"
  return 1
}

check_ws_route() {
  local d="$1"
  local code
  code="$(curl -s -o /dev/null -w '%{http_code}' -m 20 \
    -H "Connection: Upgrade" -H "Upgrade: websocket" \
    "https://${d}/api/live-screen/socket" || echo 000)"
  if [[ "$code" == "400" || "$code" == "426" || "$code" == "101" ]]; then
    pass "WSS route $d ($code)"
    return 0
  fi
  fail "WSS route $d ($code)"
  return 1
}

for d in "${DOMAINS[@]}"; do
  echo "=== $d ==="
  check_dns "$d" || true
  check_https_health "$d" || true
  check_no_cross_redirect "$d" || true
  check_ws_route "$d" || true
  echo
done

echo "Manual (each domain): login /dang-nhap, /admin, /judge, rehearsal link, WSS screen share."
if [[ "$FAILURES" -gt 0 ]]; then
  echo "Summary: $FAILURES automated check(s) failed."
  exit 1
fi
echo "Summary: automated checks passed."
exit 0
