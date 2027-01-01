#!/usr/bin/env bash
# Starts the agent server's container with exactly what Render's free plan gives it, 512 MB of memory and a tenth of a
# processor, and a Postgres beside it. The server has to start and build its tables, a row has to be there after a
# restart, a large PDF and six pictures have to fit, the sandbox has to stop bad code, the Checker's tools have to try
# enough examples in a minute, and four approaches have to be written and tested at once. Everything is thrown away at the
# end.
# Use, after `docker build -t paperplay-agents -f agents/Dockerfile .`:  bash scripts/container.sh [a PDF of your own]
set -euo pipefail
pdf="${1:-}"
name="paperplay-agents-test-$$"
small=(--memory 512m --memory-swap 512m --cpus 0.1 --read-only --tmpfs /tmp:size=64m)

# The same version as on Neon. It's only reachable from the two containers, and it's gone at the end
postgres="postgres:17-alpine@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325"
database=(--network "$name" -e "DATABASE_URL=host=postgres user=postgres")

finish() {
  status=$?
  [ "$status" = 0 ] || docker logs --tail 40 "$name" || true
  docker rm -f "$name" "$name-postgres" > /dev/null 2>&1 || true
  docker network rm "$name" > /dev/null
  exit "$status"
}
docker network create "$name" > /dev/null
trap finish EXIT
docker run -d --name "$name-postgres" --network "$name" --network-alias postgres -e POSTGRES_HOST_AUTH_METHOD=trust \
  --tmpfs /var/lib/postgresql/data "$postgres" > /dev/null
docker run -d --name "$name" "${small[@]}" "${database[@]}" -p 127.0.0.1:10000:10000 paperplay-agents > /dev/null

# Waits until the server says this about itself
until_it_says() {
  local started=$SECONDS
  until [[ "$(curl -fsS -m 10 http://127.0.0.1:10000/health 2> /dev/null)" == *"$1"* ]]; do
    [ $((SECONDS - started)) -lt 120 ] || { echo "the server never said $1"; exit 1; }
    sleep 1
  done
  echo "$1 after $((SECONDS - started)) seconds"
}
until_it_says '"status":"ok"'
until_it_says '"database":"ready"'
keep() { docker exec -i "$name" python - "$1" < scripts/keep_row.py; }
keep write
docker restart "$name" > /dev/null
until_it_says '"database":"ready"'
keep read

if [ -z "$pdf" ]; then
  pdf="$(mktemp -d)/large.pdf"
  docker run --rm -v "$PWD/scripts/make_pdf.py:/make_pdf.py:ro" paperplay-agents python -c '
import runpy, sys
sys.stdout.buffer.write(runpy.run_path("/make_pdf.py")["make"](20))' > "$pdf"
fi
# The container ends when it needs more than its limit, and then this fails too
docker run --rm "${small[@]}" "${database[@]}" -e PYTHONPATH=/app/agents -v "$PWD/scripts/memory.py:/test/memory.py:ro" \
  -v "$PWD/tests/known-concepts/birds:/test/birds:ro" -v "$pdf:/test/large.pdf:ro" \
  paperplay-agents python /test/memory.py /test/large.pdf /test/birds
docker run --rm "${small[@]}" -e PYTHONPATH=/app/agents -e MADE_UP_KEY=made-up -v "$PWD/scripts/sandbox.py:/test/sandbox.py:ro" \
  -v "$PWD/tests/known-concepts:/test/known-concepts:ro" paperplay-agents python /test/sandbox.py /test/known-concepts
docker run --rm "${small[@]}" -e PYTHONPATH=/app/agents -v "$PWD/scripts/checks.py:/test/checks.py:ro" \
  -v "$PWD/tests/known-concepts:/test/known-concepts:ro" paperplay-agents python /test/checks.py /test/known-concepts
# Four approaches at once, with the tests' own folders beside the server's code
docker run --rm "${small[@]}" "${database[@]}" -e PYTHONPATH=/app/agents -v "$PWD/scripts/four.py:/test/four.py:ro" \
  -v "$PWD/agents/tests:/app/agents/tests:ro" -v "$PWD/tests/known-concepts:/app/tests/known-concepts:ro" \
  -v "$PWD/tests/saved-answers:/app/tests/saved-answers:ro" paperplay-agents python /test/four.py
