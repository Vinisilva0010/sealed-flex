# 0001 — Design validation

State: accepted 2026-12-24 (self-reviewed by the orchestrator; independent review happens at the contract milestone).

Decisions, details in [../design-validation.md](../design-validation.md):
1. User: energy manager of a multi-tenant industrial condominium (hypothesis).
2. Publish only the target-met boolean, never the aggregate.
3. Public pool, confidential per-participant payouts, pro-rata by a public price.
4. Meter-signed sealed baseline and actual reading; public cap per participant.
5. One contract per round; all terms immutable.
6. Labelled cUSDTMock (ERC-7984) because no cUSDT exists on chain 97.
7. Tooling: Foundry 1.7.1 + @fhevm/forge 0.14.1 + @fhevm/solidity 0.14.9, pinned via npm.
