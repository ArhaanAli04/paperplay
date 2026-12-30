#!/usr/bin/env bash
# Starts the agent server's container with exactly what Render's free plan gives it: 512 MB of memory and a tenth of a
# processor. Then it sends a PDF, asks for six pictures, and fails if the server used 400 MB or more.
# Use, after `docker build -t paperplay-agents -f agents/Dockerfile .`:  bash scripts/container.sh [a PDF of your own]
set -euo pipefail
pdf="${1:-}"
folder=$(mktemp -d)
code=$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')
hash=$(printf '%s' "$code" | sha256sum | cut -d' ' -f1)

if [ -z "$pdf" ]; then
  pdf="$folder/large.pdf"
  docker run --rm -v "$PWD/scripts/make_pdf.py:/make_pdf.py:ro" paperplay-agents python -c '
import runpy, sys
sys.stdout.buffer.write(runpy.run_path("/make_pdf.py")["make"](20))' > "$pdf"
fi

name="paperplay-agents-test-$$"
docker run -d --name "$name" --memory 512m --memory-swap 512m --cpus 0.1 --read-only --tmpfs /tmp:size=64m \
  -p 127.0.0.1:10000:10000 -e MEMORY_TEST_HASH="$hash" paperplay-agents > /dev/null
trap 'docker rm -f "$name" > /dev/null' EXIT

started=$SECONDS
until curl -fsS -m 10 http://127.0.0.1:10000/health > /dev/null 2>&1; do
  [ $((SECONDS - started)) -lt 120 ] || { echo "the server didn't start"; docker logs "$name"; exit 1; }
  sleep 1
done
echo "started in $((SECONDS - started)) seconds"

ask() { curl -sS -m 900 -o "$folder/$2.json" -w '%{http_code}' -X POST -H "code: $1" -T "$pdf" http://127.0.0.1:10000/memory-test; }
[ "$(ask wrong wrong)" = 404 ] || { echo "a wrong code was accepted"; exit 1; }
status=$(ask "$code" answer)
cat "$folder/answer.json"; echo
if [ "$status" != 200 ]; then
  echo "the test call answered $status"
  docker inspect -f 'stopped for lack of memory: {{.State.OOMKilled}}' "$name"
  docker logs --tail 40 "$name"
  exit 1
fi
[ "$(ask "$code" again)" = 404 ] || { echo "the code worked twice"; exit 1; }
python3 - "$folder/answer.json" <<'PY'
import json, sys
most = json.load(open(sys.argv[1]))["memory"]["at the end"]["at most"]
print(f"at most {most} MB of 512, and the limit for this test is 400")
sys.exit(most >= 400)
PY
