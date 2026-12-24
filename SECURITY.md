# Security

- Public repo: no secrets, keys, tokens, passwords, real meter data, or personal data in commits.
- Testnet only, disposable wallet only, no mainnet and no real funds.
- Never log plaintext readings. Minimize metadata around encrypted submissions.
- Operator must not decrypt individual readings, fake the aggregate, or steal payout.
- Test replay, double submission, double claim, target manipulation, and payout theft.
- Official Zama/BNB dependencies only, pinned versions and lockfiles. No curl | sh.
