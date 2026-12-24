# SealedFlex

Factories and condominiums sell peak-demand reduction without exposing individual consumption. Each participant's meter reading is encrypted, a Zama FHE contract on BNB Smart Chain testnet sums the reductions without decrypting them, only **whether the collective target was met** becomes public, and each participant is paid a confidential amount.

**Status (2026-12-24): contracts done and tested; full testnet round and web interface not done yet.** See [PROGRESS.md](PROGRESS.md).

## Run it

Ubuntu with git and Node.js 22+:

```bash
./scripts/dev.sh
```

It installs pinned dependencies, starts a throwaway local chain and runs a full round with six fictional participants in the terminal. There is no web page or URL yet. The local round is a **cleartext simulation: nothing on it is encrypted**.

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
| Encrypted aggregation, KMS decryption and confidential payout **on testnet** | **Not proven yet**: needs test BNB for gas |
| The same flow on a local chain with Zama's cleartext stack | Simulation: proves logic and permissions, not secrecy |
| Participants, meters, readings, sponsor | Synthetic |
| `MockUSDT` / `cUSDTMock` | Testnet mocks, no value (Zama publishes no cUSDT on chain 97) |

## Tests and evidence

```bash
bash scripts/check.sh   # secret scan, contract tests, local end-to-end round
npm run preflight       # real relayer + real testnet verifier, no gas
npm run proof:testnet   # full round on BSC testnet (needs a funded disposable wallet)
```

The tests cover replay, double submission, double claim, forged result, stale measurements, early refund, hostile token return values and decryption permissions. An internal security review's critical and high findings are fixed; it is not an audit.

## How it works

- `contracts/SealedRound.sol`: one round, immutable terms. `min(max(baseline - actual, 0), cap)` is computed encrypted; readings must be signed by the participant's meter key.
- `contracts/SealedRoundFactory.sol`: pins the payout token. Meters encrypt only for rounds it created.
- `scripts/lib/round.mjs`: the simulated meter and the round steps, shared by local and testnet runs.

## Limits

- FHE hides a reading; it does not make it true. A dishonest meter, or a sponsor who enrols participants they control, is not stopped by cryptography.
- A participant who unwraps their exact payout into the public token reveals it.
- Gas and FHE compute limits have not been measured on testnet, nor with the 32-participant maximum.
- Testnet only. Not audited.

## Next step

Fund the disposable wallet, run `npm run proof:testnet`, then build the interface.
