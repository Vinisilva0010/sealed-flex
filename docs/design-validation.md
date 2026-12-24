# Design validation — Phase 0

Close this before product code. Do not invent users, revenue, or validation.

## Mechanism
Participant submits encrypted peak-period meter reading. Zama FHE contract aggregates encrypted reductions, reveals only collective target success/failure and the aggregate needed for settlement, then pays confidential cUSDT. Individual consumption stays sealed.

## Questions to answer in writing
- Named first user: factory energy manager, condominium manager, aggregator, or utility program operator. Who pays and why now.
- Money decision: peak reduction value, payout split, operator fee, penalty for missing target.
- Baseline problem: how reduction is proven without gaming the baseline or submitting fake readings.
- Threat model: operator curiosity, participant collusion, replay, double claim, metadata leakage, target manipulation.
- Sponsor fit: exact Zama track requirement, BNB Chain deployment, cUSDT use, judging criteria.
- Competitors: demand-response platforms, privacy payment apps, FHE demos already submitted. Why this is not a copy.
- Proof: testnet transactions for encrypted submission, aggregate, threshold reveal, confidential payout; what remains simulated.
- Kill criteria: FHE relayer/KMS cannot prove on BSC testnet, baseline gaming has no credible mitigation, payout is not confidential in practice, or demo needs plaintext to work.

## Synthetic demo
Six fictional participants, sealed readings, collective target, one replay attempt rejected, aggregate reveal, confidential payout receipts. No real meter data.
