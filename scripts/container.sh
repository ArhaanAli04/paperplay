#!/usr/bin/env bash
# Starts the agent server's container with exactly what Render's free plan gives it, 512 MB of memory and a tenth of a
# processor. The server has to start, a large PDF and six pictures have to fit, the sandbox has to stop bad code, and the
# Checker's tools have to try enough examples in a minute.
# Use, after `docker build -t paperplay-agents -f agents/Dockerfile .`:  bash scripts/container.sh [a PDF of your own]
set -euo pipefail
pdf="${1:-}"
name="paperplay-agents-test-$$"
small=(--memory 512m --memory-swap 512m --cpus 0.1 --read-only --tmpfs /tmp:size=64m)

docker run -d --name "$name" "${small[@]}" -p 127.0.0.1:10000:10000 paperplay-agents > /dev/null
finish() {
  status=$?
  [ "$status" = 0 ] || docker logs --tail 40 "$name"
  docker rm -f "$name" > /dev/null
  exit "$status"
}
trap finish EXIT
started=$SECONDS
until [ "$(curl -fsS -m 10 http://127.0.0.1:10000/health 2> /dev/null)" = '{"status":"ok"}' ]; do
  [ $((SECONDS - started)) -lt 120 ] || { echo "the server didn't start"; exit 1; }
  sleep 1
done
echo "the server started in $((SECONDS - started)) seconds"

if [ -z "$pdf" ]; then
  pdf="$(mktemp -d)/large.pdf"
  docker run --rm -v "$PWD/scripts/make_pdf.py:/make_pdf.py:ro" paperplay-agents python -c '
import runpy, sys
sys.stdout.buffer.write(runpy.run_path("/make_pdf.py")["make"](20))' > "$pdf"
fi
# The container ends when it needs more than its limit, and then this fails too
docker run --rm "${small[@]}" -e PYTHONPATH=/app/agents -v "$PWD/scripts/memory.py:/test/memory.py:ro" \
  -v "$PWD/tests/known-concepts/birds:/test/birds:ro" -v "$pdf:/test/large.pdf:ro" \
  paperplay-agents python /test/memory.py /test/large.pdf /test/birds
docker run --rm "${small[@]}" -e PYTHONPATH=/app/agents -e MADE_UP_KEY=made-up -v "$PWD/scripts/sandbox.py:/test/sandbox.py:ro" \
  -v "$PWD/tests/known-concepts:/test/known-concepts:ro" paperplay-agents python /test/sandbox.py /test/known-concepts
docker run --rm "${small[@]}" -e PYTHONPATH=/app/agents -v "$PWD/scripts/checks.py:/test/checks.py:ro" \
  -v "$PWD/tests/known-concepts:/test/known-concepts:ro" paperplay-agents python /test/checks.py /test/known-concepts
