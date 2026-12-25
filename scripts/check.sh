#!/usr/bin/env bash
# Milestone gate: secret scan, contract tests, local end-to-end round.
set -euo pipefail
cd "$(dirname "$0")/.."
echo "== secret scan (tracked files)"
if git grep -nIE "BEGIN (RSA|OPENSSH|EC) PRIVATE KEY|(PRIVATE_KEY|MNEMONIC|API_KEY|TOKEN)[[:space:]]*=[[:space:]]*['\"]?[A-Za-z0-9]{12,}" -- . ':!scripts/check.sh'; then
  echo "Possible secret found. Stop and review." >&2
  exit 1
fi
echo "== contract tests (Zama cleartext stack)"
npm test --silent
echo "== end to end on local anvil (cleartext, not encrypted)"
npm run e2e --silent
echo "All checks passed."
