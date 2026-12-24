#!/usr/bin/env bash
# Runs a command against a fresh anvil node carrying the local cleartext stack, then stops the node.
set -euo pipefail
cd "$(dirname "$0")/.."
port="${ANVIL_PORT:-8545}"
scripts/foundry.sh anvil --silent --port "$port" &
anvil_pid=$!
trap 'kill "$anvil_pid" 2>/dev/null || true' EXIT
for _ in $(seq 50); do
  (echo > "/dev/tcp/127.0.0.1/$port") 2>/dev/null && break
  sleep 0.2
done
export LOCAL_RPC_URL="http://127.0.0.1:$port"
node scripts/local-stack.mjs
"$@"
