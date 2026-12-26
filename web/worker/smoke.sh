#!/usr/bin/env bash
# Vérifie le bundle du Worker et le routage des assets sans requête de production.
set -euo pipefail
export WRANGLER_SEND_METRICS=false
base=http://127.0.0.1:8799
log=$(mktemp)
npx --yes wrangler@4.177.0 dev --local --ip 127.0.0.1 --port 8799 >"$log" 2>&1 &
worker_pid=$!
cleanup() { kill "$worker_pid" 2>/dev/null || true; if [[ ${1:-0} != 0 ]]; then cat "$log"; fi; rm -f "$log" "$log.html"; }
trap 'cleanup $?' EXIT
for n in {1..60}; do
  if curl --silent --fail --max-time 2 "$base/" >/dev/null; then break; fi
  if ! kill -0 "$worker_pid" 2>/dev/null; then exit 1; fi
  sleep 1
done
curl --silent --fail --max-time 10 "$base/" >"$log.html"
grep -q 'Quête' "$log.html"
curl --silent --fail --max-time 10 "$base/jouer/" >/dev/null
test "$(curl -s --max-time 10 -o /dev/null -w '%{http_code}' "$base/api/analytics")" = 405
body='{"event":"played","mode":"walk","quality":"auto","device":"keyboard"}'
test "$(curl -s --max-time 10 -o /dev/null -w '%{http_code}' -X POST "$base/api/analytics" -H "Origin: $base" -H 'Content-Type: application/json' --data "$body")" = 204
test "$(curl -s --max-time 10 -o /dev/null -w '%{http_code}' -X POST "$base/api/analytics" -H 'Origin: https://unrelated.example' -H 'Content-Type: application/json' --data "$body")" = 403
echo "Assets et endpoint Analytics Engine local : OK"
