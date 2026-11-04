#!/usr/bin/env bash
# Verify column widths on the gap share tab (no secret output).
set -euo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-/opt/ai-arena}"
cd "$DEPLOY_DIR"

while IFS= read -r line || [[ -n "$line" ]]; do
  [[ "$line" =~ ^[A-Za-z_][A-Za-z0-9_]*= ]] || continue
  [[ "$line" =~ ^# ]] && continue
  export "$line"
done < .env.production

: "${GOOGLE_SHEETS_CLIENT_ID:?}"
: "${GOOGLE_SHEETS_CLIENT_SECRET:?}"
: "${GOOGLE_SHEETS_REFRESH_TOKEN:?}"
: "${GOOGLE_SHEETS_SPREADSHEET_ID:?}"
SHEET_NAME="${GOOGLE_SHEETS_SHEET_NAME%\"}"
SHEET_NAME="${SHEET_NAME#\"}"

TOKEN_JSON="$(curl -sS -X POST https://oauth2.googleapis.com/token \
  -d "client_id=${GOOGLE_SHEETS_CLIENT_ID}" \
  -d "client_secret=${GOOGLE_SHEETS_CLIENT_SECRET}" \
  -d "refresh_token=${GOOGLE_SHEETS_REFRESH_TOKEN}" \
  -d "grant_type=refresh_token")"
ACCESS="$(printf '%s' "$TOKEN_JSON" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("access_token",""))')"
[[ -n "$ACCESS" ]] || { echo "ERROR: OAuth failed" >&2; exit 1; }

python3 - <<'PY' "$ACCESS" "$GOOGLE_SHEETS_SPREADSHEET_ID" "$SHEET_NAME"
import json, sys, urllib.request
access, spreadsheet_id, sheet_name = sys.argv[1:4]
expected = [70, 175, 190, 260, 190, 260, 210, 320, 190]
url = f"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}?fields=sheets(properties,data(columnMetadata))"
req = urllib.request.Request(url, headers={"Authorization": f"Bearer {access}"})
with urllib.request.urlopen(req) as resp:
    data = json.load(resp)
sheet_id = None
widths = []
for sheet in data.get("sheets", []):
    if sheet.get("properties", {}).get("title") == sheet_name:
        sheet_id = sheet["properties"]["sheetId"]
        meta = (sheet.get("data") or [{}])[0].get("columnMetadata") or []
        widths = [int(round(m.get("pixelSize", 0))) for m in meta[:9]]
        break
if sheet_id is None:
    raise SystemExit(f"ERROR: tab not found: {sheet_name}")
if len(widths) < 9:
    raise SystemExit(f"ERROR: only {len(widths)} column metadata entries")
for i, (got, want) in enumerate(zip(widths, expected)):
    if abs(got - want) > 3:
        raise SystemExit(f"ERROR: column {i+1} width {got}px expected ~{want}px")
print(f"OK: sheetId={sheet_id} column widths match expected layout ({widths})")
PY
