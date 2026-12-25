# Progress

- Branch: feat/sealed-flex-mvp. PR #1 is ready for review and unmerged: https://github.com/Vinisilva0010/sealed-flex/pull/1
- Deadline: 2027-01-15 20:59 America/Sao_Paulo.

## Phases
- Phase 0: closed 2026-12-24 (docs/design-validation.md).
- Phase 1: **closed 2026-12-25**. The owner ran `npm run proof:testnet` locally; evidence in [proof/bsc-testnet.json](proof/bsc-testnet.json) (checked 2026-12-25T16:09:27.739Z, chain 97).
  - Done: real relayer encryption + on-chain input verification on chain 97 (proof/bsc-testnet-preflight.json).
  - Done: full round on local anvil, cleartext stack (`npm run e2e`); not evidence of secrecy.
  - Done on BSC testnet: 27 transactions (blocks 150563463–150564565, 19,331,510 gas total), encrypted aggregate, KMS decryption of one public boolean, 200 kWh target met (`targetMet: true`), six confidential payouts. Round: [0x1B2B1a426d5796B5a9aad5192b16B1047d6989D7](https://testnet.bscscan.com/address/0x1B2B1a426d5796B5a9aad5192b16B1047d6989D7); publish result: [0x4ae0a8002fc66c524daa52c4964f93b0c7c8f71235fd54d5a657968b95ec032b](https://testnet.bscscan.com/tx/0x4ae0a8002fc66c524daa52c4964f93b0c7c8f71235fd54d5a657968b95ec032b).
  - Attacks recorded in the proof file: replay by same participant `AlreadySubmitted`, replay by another participant `BadMeterSignature`, double claim `AlreadyPaid`, outsider decryption `NotEntitledError`. Terminal run also confirmed participants 0 and 3 decrypt their expected own payout.
  - Honest limits: participants, meters, readings and money are synthetic; payout token is `cUSDTMock` over `MockUSDT`; the web interface remains a local cleartext simulation.
- Phase 2: contracts and 25 tests done; security review and re-review done, fixes applied (last low findings after the re-review were not re-reviewed).
- Phase 3 (interface): done on the local cleartext stack (owner instruction 2026-12-24). Visual gate: docs/screenshots/{desktop,mobile}-{1-guide,2-one-sealed,3-result,4-missed,5-proof}.png.
- Phase 4: done for the simulation: 25 contract tests, `npm run ui-eval` (full round, attacks, axe WCAG A/AA, stale tab, busy port, cross-origin, field allowlist), proof page, adversarial UI review with its high and medium findings fixed (fixes checked by ui-eval, not re-reviewed). Proof page text updated after the testnet run to show the real round; a fresh browser re-check of that page is still pending.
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

All steps but `resolve` measured on an anvil fork of BSC testnet with real relayer input proofs; `resolve` (250,767 gas) comes from the local cleartext stack. The real run on 2026-12-25 used 19,331,510 gas across 27 transactions, close to the 19,338,967 estimate.

## Remaining before submission
Hosted demo website, 3-minute video, X post and the submission itself (owner approval required) before 2027-01-15 20:59 America/Sao_Paulo. See docs/submission-package.md.

## Blocker record
No official FHE/testnet blocker found. Gas and Phase 1 proof blockers are resolved.

## Notes
- Official rules ask for a **3-minute** video, a demo website and an X post; plan the submission package accordingly.
- `npm run proof:testnet` ran successfully on BSC testnet on 2026-12-25 (27 transactions, proof/bsc-testnet.json). Do not rerun it without a reason; it spends testnet gas and deploys fresh contracts.
- @fhevm/forge 0.14.1 installs forge-only implementations on anvil; scripts/local-stack.mjs swaps in the plain ones.
- On WSL, "forge" on PATH may be Atlassian's CLI. Always use scripts/foundry.sh.
- One fresh clone inside the agent's temporary directory had `forge build` killed (cause unknown); a fresh clone under the home directory passed `./scripts/dev.sh`.
- One local end-to-end run had an `actual` submission revert on chain after a successful estimate; 40 reruns did not reproduce it. Cause unconfirmed; transactions now carry 30% gas headroom and failures report gas used/limit.
- Unexplained SIGKILL twice on this machine (a `forge build` in a scratch clone; a file-editing python script, which left index.html empty until restored from git). No kernel OOM record. Commit before edits.
