#!/usr/bin/env bash
# Runs the lockfile-pinned Foundry binary. Never resolves "forge" from PATH, where unrelated tools
# (for example Atlassian's Forge CLI) share the name.
#   scripts/foundry.sh forge|anvil [args...]
set -euo pipefail
tool="$1"; shift
case "$(uname -m)" in
  x86_64) arch=amd64 ;;
  aarch64 | arm64) arch=arm64 ;;
  *) echo "Unsupported CPU: $(uname -m)" >&2; exit 1 ;;
esac
bin="$(dirname "$0")/../node_modules/@foundry-rs/${tool}-linux-${arch}/bin/${tool}"
[ -x "$bin" ] || { echo "Missing $tool. Run: npm ci" >&2; exit 1; }
exec "$bin" "$@"
