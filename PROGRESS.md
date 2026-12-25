# Progress

- Branch: feat/sealed-flex-mvp. PR #1 is ready for review and unmerged: https://github.com/Vinisilva0010/sealed-flex/pull/1
- Deadline: 2027-01-15 20:59 America/Sao_Paulo.

## Phases
- Phase 0: closed 2026-12-24 (docs/design-validation.md).
- Phase 1: **open**, funded and waiting for the owner to run the proof locally (the disposable wallet key stays on the owner's computer).
  - Done: real relayer encryption + on-chain input verification on chain 97 (proof/bsc-testnet-preflight.json).
  - Done: full round on local anvil, cleartext stack (`npm run e2e`); not evidence of secrecy.
  - Pending: aggregate, KMS reveal and confidential payout on BSC testnet (`npm run proof:testnet`).
- Phase 2: contracts and 25 tests done; security review and re-review done, fixes applied (last low findings after the re-review were not re-reviewed).
- Phase 3 (interface): done on the local cleartext stack (owner instruction 2026-12-24). Visual gate: docs/screenshots/{desktop,mobile}-{1-guide,2-one-sealed,3-result,4-missed,5-proof}.png.
- Phase 4: done for the simulation: 25 contract tests, `npm run ui-eval` (full round, attacks, axe WCAG A/AA, stale tab, busy port, cross-origin, field allowlist), proof page, adversarial UI review with its high and medium findings fixed (fixes checked by ui-eval, not re-reviewed). Redo the proof page check after the testnet run.
- Phase 5: drafts only (docs/pitch.md, demo-script.md, x-thread.md, submission-package.md). No video recorded, no hosted website.

## Testnet cost (measured 2026-12-24, `npm run estimate`, proof/bsc-testnet-estimate.json)
| | |
|---|---|
| Total gas, full proof (6 participants) | 19,338,967 |
| Gas price | 0.1 gwei |
| Expected spend | 0.0019338967 tBNB |
| **Required balance** (15% margin, participant stipends) | **0.002426350155 tBNB** |
| Wallet balance (2026-12-25) | 0.1005 tBNB |
| **Missing** | **0 tBNB** |

All steps but `resolve` measured on an anvil fork of BSC testnet with real relayer input proofs; `resolve` (250,767 gas) comes from the local cleartext stack. The wallet was funded after that measurement; the full testnet proof still has not run.

## Waiting on the owner
The disposable wallet `0x98CB19eac63e4927ab0bBEB4dB3438e98166276D` holds 0.1005 tBNB (2026-12-25), far above the 0.002426350155 tBNB required balance. Run this one command in Ubuntu:

```bash
cd ~/sealed-flex && git fetch origin && git checkout feat/sealed-flex-mvp && git pull --ff-only && { [ -d node_modules ] || npm ci --no-audit --no-fund; } && npm run proof:testnet
```

It uses the disposable key already on the owner's computer (`~/.config/sealed-flex/deployer.key` by default), waits through the 7-minute baseline window, and writes `proof/bsc-testnet.json` on success. The script refuses to start if the balance cannot cover the whole run. Phase 1 is not done until that file and its transactions exist.

## Blocker record
No official FHE/testnet blocker found. The gas blocker is resolved; Phase 1 stays open only until the owner runs the funded proof locally.

## Notes
- Official rules ask for a **3-minute** video, a demo website and an X post; plan the submission package accordingly.
- `npm run proof:testnet` has not run on testnet yet; expect to adjust timeouts or gas funding on the first run.
- @fhevm/forge 0.14.1 installs forge-only implementations on anvil; scripts/local-stack.mjs swaps in the plain ones.
- On WSL, "forge" on PATH may be Atlassian's CLI. Always use scripts/foundry.sh.
- One fresh clone inside the agent's temporary directory had `forge build` killed (cause unknown); a fresh clone under the home directory passed `./scripts/dev.sh`.
- One local end-to-end run had an `actual` submission revert on chain after a successful estimate; 40 reruns did not reproduce it. Cause unconfirmed; transactions now carry 30% gas headroom and failures report gas used/limit.
- Unexplained SIGKILL twice on this machine (a `forge build` in a scratch clone; a file-editing python script, which left index.html empty until restored from git). No kernel OOM record. Commit before edits.
