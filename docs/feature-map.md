# Feature map

Update every milestone. Every row needs executable proof.

| Feature | State | Proof |
|---|---|---|
| Design validation before code | done | docs/decisions/0001-design-validation.md |
| FHE encrypted input on BSC testnet | done (eth_call, no tx) | proof/bsc-testnet-preflight.json |
| Aggregate without decrypting individuals | local only | test/SealedRound.t.sol; testnet tx pending |
| Collective target reveal only | local only | docs/screenshots/desktop-3-result.png; testnet pending |
| Confidential cUSDT payout | local only | test + `npm run e2e`; testnet tx pending |
| Replay/double-claim rejection | done | test/SealedRound.t.sol |
| Guided balloon tour | done | docs/screenshots/desktop-1-guide.png, mobile-1-guide.png |
| One-command Ubuntu demo | done (simulation) | ./scripts/dev.sh |
| Submission package before deadline | drafts | docs/submission-package.md |
