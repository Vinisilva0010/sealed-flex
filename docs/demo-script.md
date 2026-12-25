# Demo scripts

The interactive demo is a **local cleartext simulation**. Say so on camera. Show testnet evidence only from the `/proof` page, and only what it lists as real.

## 90 seconds
| Time | Screen | Say |
|---|---|---|
| 0:00 | First screen, tour open | "Six factory units can sell a peak reduction together. None of them will show the others its meter." |
| 0:12 | "Seal all usual-load readings" | "Each meter seals its usual load before the event. The chain sees a handle, not a number." |
| 0:25 | "Start the peak event", "Seal all peak readings" | "Then the load during the peak. The contract works out each saving and the total without opening them." |
| 0:40 | "Open the one answer" | "One thing comes out: target met. The total itself is never published." |
| 0:52 | "Pay every unit privately", "Open as Unit A" | "Each unit is paid for its own saving. Unit A opens its amount; nobody else in the site can." |
| 1:05 | "Claim twice", "Let Unit B read" | "Claiming twice fails. A neighbour asking for the amount is refused." |
| 1:15 | `/proof` | "This screen run is a simulation. Here is what already ran on BSC testnet, and what has not." |

## 3 minutes (submission video)
Add to the 90-second cut:
1. **Problem (30 s):** the three parties: unit, site energy manager, buyer of the reduction.
2. **Missed target (25 s):** new round with target 300 → missed → nobody is paid, the sponsor gets the pool back.
3. **Under the hood (35 s):** `contracts/SealedRound.sol`: encrypted `min(max(baseline - actual, 0), cap)`, one boolean made public, KMS signatures checked on chain; factory pins the token.
4. **Limits (20 s):** a dishonest meter is not stopped by cryptography; the sponsor learns the total paid; not audited.

The testnet run exists (2026-12-25, proof/bsc-testnet.json): in the final video, show the /proof page and BscScan links for the round contract and the KMS publish transaction, and say plainly that the interactive screen run is a local cleartext simulation with synthetic participants, readings and mock money.
