#!/usr/bin/env bash
# Starts the agent server's container with exactly what Render's free plan gives it, 512 MB of memory and a tenth of a
# processor, and measures what it needs for a large PDF and six pictures.
# Use, after `docker build -t paperplay-agents -f agents/Dockerfile .`:  bash scripts/container.sh [a PDF of your own]
set -euo pipefail
pdf="${1:-}"
name="paperplay-agents-test-$$"
code=$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')
hash=$(printf '%s' "$code" | sha256sum | cut -d' ' -f1)

if [ -z "$pdf" ]; then
  pdf="$(mktemp -d)/large.pdf"
  docker run --rm -v "$PWD/scripts/make_pdf.py:/make_pdf.py:ro" paperplay-agents python -c '
import runpy, sys
sys.stdout.buffer.write(runpy.run_path("/make_pdf.py")["make"](20))' > "$pdf"
fi

docker run -d --name "$name" --memory 512m --memory-swap 512m --cpus 0.1 --read-only --tmpfs /tmp:size=64m \
  -p 127.0.0.1:10000:10000 -e MEMORY_TEST_HASH="$hash" paperplay-agents > /dev/null
finish() {
  status=$?
  if [ "$status" != 0 ]; then
    docker inspect -f 'stopped for lack of memory: {{.State.OOMKilled}}' "$name"
    docker logs --tail 40 "$name"
  fi
  docker rm -f "$name" > /dev/null
  exit "$status"
}
trap finish EXIT
bash scripts/measure.sh http://127.0.0.1:10000 "$code" "$pdf"
