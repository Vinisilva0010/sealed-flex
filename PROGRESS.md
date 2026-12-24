# Progress

- Branch: feat/sealed-flex-mvp. Draft PR: https://github.com/Vinisilva0010/sealed-flex/pull/1
- Deadline: 2027-01-15 20:59 America/Sao_Paulo.
- Phase 0: closed 2026-12-24 (docs/design-validation.md).
- Phase 1: in progress.
  - Done: real relayer encryption + on-chain input verification on chain 97, no gas (proof/bsc-testnet-preflight.json).
  - Done: full round on local anvil with the cleartext stack (`npm run e2e`), not evidence of secrecy.
  - Pending: full round on BSC testnet (`npm run proof:testnet`), needs test BNB.
- Phase 2: contract and 17 tests written (test/SealedRound.t.sol); independent security review pending.
- Gate: `bash scripts/check.sh` passes on 2026-12-24.
- Waiting on owner: 0.02 test BNB for disposable wallet 0x98CB19eac63e4927ab0bBEB4dB3438e98166276D.
- Blockers: none recorded.

## Notes
- @fhevm/forge 0.14.1 installs forge-only implementations on anvil; scripts/local-stack.mjs swaps in the plain ones and env.mjs sets the matching EIP-712 domain.
- On WSL, "forge" on PATH may be Atlassian's CLI. Always use scripts/foundry.sh.
