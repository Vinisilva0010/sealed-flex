#!/usr/bin/env bash
# One command, no configuration: installs pinned dependencies if missing, starts a throwaway local
# chain with synthetic participants and serves the demo. SIMULATION: nothing on it is encrypted.
set -euo pipefail
cd "$(dirname "$0")/.."

need() { command -v "$1" >/dev/null 2>&1 || { echo "Missing $1. Run: $2" >&2; exit 1; }; }
need git "sudo apt-get install -y git"
need node "install Node.js 22 or newer from https://nodejs.org/en/download"
need npm "install Node.js 22 or newer from https://nodejs.org/en/download"
if [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  echo "Node $(node -v) is too old. Install Node.js 22 or newer from https://nodejs.org/en/download" >&2
  exit 1
fi

# Reinstall only when the lockfile is newer than the installed tree.
if [ ! -f node_modules/.package-lock.json ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  echo "Installing pinned dependencies..."
  npm ci --no-audit --no-fund || { echo "Install failed. Run: npm ci" >&2; exit 1; }
fi

echo "Compiling contracts..."
scripts/foundry.sh forge build >/dev/null 2>&1 || { echo "Compile failed. Run: npm run build" >&2; exit 1; }

echo "Starting the local chain (CLEARTEXT SIMULATION)..."
ANVIL_PORT="${ANVIL_PORT:-8545}" exec scripts/with-anvil.sh node app/server.mjs
