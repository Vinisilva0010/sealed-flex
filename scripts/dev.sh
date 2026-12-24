#!/usr/bin/env bash
# One command, no configuration: installs pinned dependencies if missing and runs a full sealed round
# with synthetic participants on a throwaway local chain.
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

if [ ! -d node_modules ]; then
  echo "Installing pinned dependencies (first run only)..."
  npm ci --no-audit --no-fund || { echo "Install failed. Run: npm ci" >&2; exit 1; }
fi

echo "Compiling contracts..."
scripts/foundry.sh forge build >/dev/null 2>&1 || { echo "Compile failed. Run: npm run build" >&2; exit 1; }

echo "Running a sealed round on a local chain (CLEARTEXT SIMULATION, nothing is encrypted)..."
ANVIL_PORT="${ANVIL_PORT:-8545}" scripts/with-anvil.sh node scripts/e2e.mjs local || {
  echo "Demo failed. If port ${ANVIL_PORT:-8545} is busy, run: ANVIL_PORT=8600 ./scripts/dev.sh" >&2
  exit 1
}
echo
echo "The web interface is not built yet (see PROGRESS.md). Real testnet evidence: proof/"
