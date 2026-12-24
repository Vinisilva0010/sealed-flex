# Feature map

Update every milestone. Every row needs executable proof.

| Feature | State | Proof |
|---|---|---|
| Design validation before code | done | docs/decisions/0001-design-validation.md |
| FHE encrypted input on BSC testnet | done (eth_call, no tx) | proof/bsc-testnet-preflight.json |
| Aggregate without decrypting individuals | local only | test/SealedRound.t.sol; testnet tx pending |
| Collective target reveal only | local only | test + `npm run e2e`; testnet and screenshot pending |
| Confidential cUSDT payout | local only | test + `npm run e2e`; testnet tx pending |
| Replay/double-claim rejection | done | test/SealedRound.t.sol |
| Guided balloon tour | pending | desktop/mobile screenshots |
| One-command Ubuntu demo | partial (terminal, no URL) | ./scripts/dev.sh |
| Submission package before deadline | pending | docs/submission-package.md |
