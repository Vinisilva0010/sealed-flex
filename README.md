# SealedFlex

Factories and condominiums sell peak-demand reduction without exposing individual consumption. Each participant's meter reading is encrypted, a Zama FHE contract on BNB Smart Chain testnet sums the reductions without decrypting them, only **whether the collective target was met** becomes public, and each participant is paid a confidential amount.

**Status (2026-12-25): Phase 1 is closed. The full sealed round ran on BSC testnet (chain 97): 27 transactions, encrypted aggregate, KMS reveal of one public boolean (`targetMet: true` for a 200 kWh target), and six confidential payouts.** Evidence: [proof/bsc-testnet.json](proof/bsc-testnet.json) · [round contract](https://testnet.bscscan.com/address/0x1B2B1a426d5796B5a9aad5192b16B1047d6989D7) · [create round](https://testnet.bscscan.com/tx/0x5301286a611ef820f9926a6b47722de75315e3fbc443c58a7134448648b149d0) · [publish result with KMS proof](https://testnet.bscscan.com/tx/0x4ae0a8002fc66c524daa52c4964f93b0c7c8f71235fd54d5a657968b95ec032b) · [first confidential payout](https://testnet.bscscan.com/tx/0x5c4074a6b32de239701a03f4d5c49d8d424f4e460ce3b70a4574e8ed9ede4c71). The hosted demo in [`demo/`](demo/) is an in-browser simulation of the same round (deploy: import this repo in Vercel, `vercel.json` already points at `demo/`); participants, meters, readings and money are synthetic. See [PROGRESS.md](PROGRESS.md).

| Desktop | Mobile |
|---|---|
| <img src="docs/screenshots/desktop-3-result.png" alt="Sealed meter room after a met target: sealed readings, aggregate chamber, private payouts" width="640"> | <img src="docs/screenshots/mobile-1-guide.png" alt="Mobile first screen with the guided balloon open" width="220"> |

More: [guide open](docs/screenshots/desktop-1-guide.png) · [one sealed reading](docs/screenshots/desktop-2-one-sealed.png) · [target missed](docs/screenshots/desktop-4-missed.png) · [proof page](docs/screenshots/desktop-5-proof.png)

## Run it

Ubuntu with git and Node.js 22+:

```bash
./scripts/dev.sh
```

It installs pinned dependencies, starts a throwaway local chain with six fictional units and prints the URL (http://127.0.0.1:4173). Use `PORT=` or `ANVIL_PORT=` if a port is busy. The demo is a **cleartext simulation: nothing on it is encrypted**.

## What stays sealed

| Data | Who can read it |
|---|---|
| Baseline, actual reading, individual reduction | nobody |
| Aggregate reduction | nobody during the round; on a met round the sponsor can derive it from their refund |
| Target met: yes/no | public |
| A participant's payout | that participant |
| Addresses, timing, caps, target, price, pool size | public |

Limits and threat model: [docs/design-validation.md](docs/design-validation.md).

## What is real and what is simulated

| | State |
|---|---|
| Encryption by Zama's hosted relayer, input proof verified by the deployed chain 97 contract | **Real**, [proof/bsc-testnet-preflight.json](proof/bsc-testnet-preflight.json) (`eth_call`, no transaction) |
| Encrypted aggregation, KMS decryption and confidential payout **on testnet** | **Real**, [proof/bsc-testnet.json](proof/bsc-testnet.json): 27 transactions on chain 97, checked 2026-12-25T16:09:27.739Z; replay rejected (`AlreadySubmitted` / `BadMeterSignature`), double claim rejected (`AlreadyPaid`), outsider decryption refused (`NotEntitledError`) |
| The same flow on a local chain with Zama's cleartext stack | Simulation: proves logic and permissions, not secrecy |
| The web interface | Real interface on the local simulation |
| Participants, meters, readings, sponsor | Synthetic |
| `MockUSDT` / `cUSDTMock` | Testnet mocks, no value (Zama publishes no cUSDT on chain 97) |

## Tests and evidence

```bash
bash scripts/check.sh   # secret scan, contract tests, local end-to-end round
npm run ui-eval         # browser: full round, attacks, accessibility, screenshots (needs Chromium)
npm run estimate        # testnet gas cost, measured on a fork; sends nothing
npm run preflight       # real relayer + real testnet verifier, no gas
npm run proof:testnet   # full round on BSC testnet (needs a funded disposable wallet)
```

The tests cover replay, double submission, double claim, forged result, stale measurements, early refund, hostile token return values and decryption permissions. An internal security review's critical and high findings are fixed; it is not an audit.

## How it works

- `contracts/SealedRound.sol`: one round, immutable terms. `min(max(baseline - actual, 0), cap)` is computed encrypted; readings must be signed by the participant's meter key.
- `contracts/SealedRoundFactory.sol`: pins the payout token. Meters encrypt only for rounds it created.
- `app/`: local server and interface; readings never reach the browser.
- `scripts/lib/round.mjs`: the simulated meter and the round steps, shared by local and testnet runs.

## Limits

- FHE hides a reading; it does not make it true. A dishonest meter, or a sponsor who enrols participants they control, is not stopped by cryptography.
- A participant who unwraps their exact payout into the public token reveals it.
- The 6-participant testnet proof used 19,331,510 gas across 27 transactions. Gas and FHE compute limits have not been measured with the 32-participant maximum.
- Testnet only. Not audited.

## Submission status

Phase 1 (BSC testnet FHE proof) is done; see [proof/bsc-testnet.json](proof/bsc-testnet.json). Still pending before the 2027-01-15 20:59 America/Sao_Paulo deadline: the 3-minute video, the X post and the submission itself, which needs owner approval. The hosted demo (`demo/`, static, Vercel-ready) and the local interface are cleartext simulations with synthetic participants, meters, readings and mock money; secrecy itself is proven on BSC testnet above. Drafts and checklist: [docs/submission-package.md](docs/submission-package.md).
