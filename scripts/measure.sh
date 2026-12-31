#!/usr/bin/env bash
# Sends a PDF to a running agent server, asks for six pictures, and fails if it used 400 MB or more.
# Use: bash scripts/measure.sh <address> <one-time code> <PDF>
set -euo pipefail
address="$1" code="$2" pdf="$3"
folder=$(mktemp -d)

# On Render, a sleeping server needs about a minute to wake up
started=$SECONDS
until curl -fsS -m 90 "$address/health" > /dev/null 2>&1; do
  [ $((SECONDS - started)) -lt 180 ] || { echo "the server didn't answer"; exit 1; }
  sleep 1
done
echo "answered after $((SECONDS - started)) seconds"

ask() { curl -sS -m 900 -o "$folder/$2.json" -w '%{http_code}' -X POST -H "code: $1" -T "$pdf" "$address/memory-test"; }
[ "$(ask wrong wrong)" = 404 ] || { echo "a wrong code was accepted"; exit 1; }
status=$(ask "$code" answer)
# Render may still be building the version that knows this code
while [ "$status" = 404 ] && [ $((SECONDS - started)) -lt 900 ]; do sleep 30; status=$(ask "$code" answer); done
[ "$status" = 200 ] || { echo "the test call answered $status"; exit 1; }
cat "$folder/answer.json"; echo
[ "$(ask "$code" again)" = 404 ] || { echo "the code worked twice"; exit 1; }
python3 - "$folder/answer.json" <<'PY'
import json, sys
most = json.load(open(sys.argv[1]))["memory"]["at the end"]["at most"]
print(f"at most {most} MB of 512, and the limit for this test is 400")
sys.exit(most >= 400)
PY
