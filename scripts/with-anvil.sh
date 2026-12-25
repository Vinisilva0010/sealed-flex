#!/usr/bin/env bash
# Runs a command against a fresh anvil node carrying the local cleartext stack, then stops the node.
set -euo pipefail
cd "$(dirname "$0")/.."
port="${ANVIL_PORT:-8545}"
if (echo > "/dev/tcp/127.0.0.1/$port") 2>/dev/null; then
  echo "Port $port is already in use. Run: ANVIL_PORT=8600 ./scripts/dev.sh" >&2
  exit 1
fi
# --allow-origin: by default anvil lets any web page read it, and this chain stores plaintext.
scripts/foundry.sh anvil --silent --port "$port" --allow-origin "http://sealedflex.invalid" &
anvil_pid=$!
trap 'kill "$anvil_pid" 2>/dev/null || true' EXIT
for _ in $(seq 50); do
  (echo > "/dev/tcp/127.0.0.1/$port") 2>/dev/null && break
  sleep 0.2
done
kill -0 "$anvil_pid" 2>/dev/null || { echo "The local chain did not start. Run: ANVIL_PORT=8600 ./scripts/dev.sh" >&2; exit 1; }
export LOCAL_RPC_URL="http://127.0.0.1:$port"
node scripts/local-stack.mjs
"$@"
