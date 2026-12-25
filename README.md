# SealedFlex

Factories and condominiums sell peak-demand reduction without exposing individual consumption. Each participant's meter reading is encrypted, a Zama FHE contract on BNB Smart Chain testnet sums the reductions without decrypting them, only **whether the collective target was met** becomes public, and each participant is paid a confidential amount.

**Status (2026-12-25): contracts and interface work on a local simulation. The disposable testnet wallet is funded (0.1005 tBNB), but the full flow has not run on BSC testnet yet; it is waiting for the owner to run the proof locally.** See [PROGRESS.md](PROGRESS.md).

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
| Encrypted aggregation, KMS decryption and confidential payout **on testnet** | **Not proven yet**: wallet funded, owner proof run pending |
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
- Gas and FHE compute limits have not been measured on testnet, nor with the 32-participant maximum.
- Testnet only. Not audited.

## Next step

The disposable wallet holds 0.1005 tBNB against a measured required balance of 0.002426350155 tBNB. On the owner's Ubuntu machine, run this one command:

```bash
cd ~/sealed-flex && git fetch origin && git checkout feat/sealed-flex-mvp && git pull --ff-only && { [ -d node_modules ] || npm ci --no-audit --no-fund; } && npm run proof:testnet
```

It waits through the 7-minute baseline window and writes `proof/bsc-testnet.json` on success. Then publish the transactions on the proof page and record the video. Demo and submission drafts: [docs/submission-package.md](docs/submission-package.md).
