#!/usr/bin/env bash
# The whole of PaperPlay on one computer, without any account: the app with the service beside it, the agent server in its
# container with Render's limits, Postgres, and a stand-in for Neon Auth and Google. tests/copy/ask.ts asks both servers
# who gets in, and tests/copy/run.ts makes a run and kills the server in the middle of it. Everything is thrown away at the
# end, the key of the sign-in too: it never leaves the memory.
# Use, after `npm ci`, `npm run build` and `docker build -t paperplay-agents -f agents/Dockerfile .`:  bash scripts/test-copy.sh
set -euo pipefail
name="paperplay-copy-$$"
app="http://127.0.0.1:4173" neon="http://127.0.0.1:4175" agents="http://127.0.0.1:10000"
# The same version as on Neon
postgres="postgres:17-alpine@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325"
log="$(mktemp -d)"
pids=()

finish() {
  status=$?
  [ "$status" = 0 ] || { docker logs --tail 40 "$name" || true; tail -n 20 "$log"/*; }
  docker rm -f "$name" "$name-postgres" > /dev/null 2>&1 || true
  for pid in "${pids[@]}"; do kill -- "-$pid" 2> /dev/null || true; done
  exit "$status"
}
trap finish EXIT
until_there() {
  local started=$SECONDS
  until [[ "$(curl -fsS -m 10 "$1" 2> /dev/null)" == *"$2"* ]]; do
    [ $((SECONDS - started)) -lt 120 ] || { echo "$1 never said $2"; exit 1; }
    sleep 1
  done
}

# Each in a group of its own, so that what they start ends with them
set -m
npm run -s sign-in > "$log/sign-in" 2>&1 & pids+=($!)
npm run -s service > "$log/service" 2>&1 & pids+=($!)
set +m
# On this computer's own network, because the sign-in is only good at 127.0.0.1. Postgres listens there alone
docker run -d --name "$name-postgres" --network host -e POSTGRES_HOST_AUTH_METHOD=trust --tmpfs /var/lib/postgresql/data \
  "$postgres" -c listen_addresses=127.0.0.1 -p 5439 > /dev/null
docker run -d --name "$name" --network host --memory 512m --memory-swap 512m --cpus 0.1 --read-only --tmpfs /tmp:size=64m \
  -e "DATABASE_URL=host=127.0.0.1 port=5439 user=postgres" -e "NEON_AUTH_URL=$neon/auth" -e ALLOWED_EMAIL=owner@example.com \
  -e "APP_ADDRESSES=$app" -e VISUALS_SAVE_KEY=only-a-test-1 paperplay-agents > /dev/null
until_there "$neon/auth/.well-known/jwks.json" keys
until_there "$app/api/health" ok
until_there "$agents/health" '"database":"ready"'
node tests/copy/ask.ts "$app" "$agents" "$neon"
# A whole run, and the server is killed in the middle of it. Its visual then opens while the server is off
node tests/copy/run.ts "$agents" "$neon" "$name" "$app"
