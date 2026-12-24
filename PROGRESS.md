# Progress

- Branch: feat/sealed-flex-mvp. Draft PR: https://github.com/Vinisilva0010/sealed-flex/pull/1
- Deadline: 2027-01-15 20:59 America/Sao_Paulo.

## Phases
- Phase 0: closed 2026-12-24 (docs/design-validation.md).
- Phase 1: **open**, waiting for test BNB.
  - Done: real relayer encryption + on-chain input verification on chain 97 (proof/bsc-testnet-preflight.json).
  - Done: full round on local anvil, cleartext stack (`npm run e2e`); not evidence of secrecy.
  - Pending: aggregate, KMS reveal and confidential payout on BSC testnet (`npm run proof:testnet`).
- Phase 2: contracts and 25 tests done; security review and re-review done, fixes applied (last low findings after the re-review were not re-reviewed).
- Phase 3 (interface) and later: not started; gated on Phase 1.

## Waiting on the owner
Send test BNB (0.02 is enough) to the disposable wallet `0x98CB19eac63e4927ab0bBEB4dB3438e98166276D`, then run `npm run proof:testnet`.
Official faucet: https://www.bnbchain.org/en/testnet-faucet (needs a small mainnet BNB balance; other faucets need a captcha).

## Blocker record
No official FHE/testnet blocker found. The only thing stopping Phase 1 is gas: balance 0 tBNB on 2026-12-24.

## Notes
- Official rules ask for a **3-minute** video, a demo website and an X post; plan the submission package accordingly.
- `npm run proof:testnet` has not run on testnet yet; expect to adjust timeouts or gas funding on the first run.
- @fhevm/forge 0.14.1 installs forge-only implementations on anvil; scripts/local-stack.mjs swaps in the plain ones.
- On WSL, "forge" on PATH may be Atlassian's CLI. Always use scripts/foundry.sh.
- One fresh clone inside the agent's temporary directory had `forge build` killed (cause unknown); a fresh clone under the home directory passed `./scripts/dev.sh`.
- One local end-to-end run had an `actual` submission revert on chain after a successful estimate; 40 reruns did not reproduce it. Cause unconfirmed; transactions now carry 30% gas headroom and failures report gas used/limit.
