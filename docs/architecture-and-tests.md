# Architecture and tests

## Direction
- Official Zama FHEVM/confidential token path on BNB Chain testnet first; no custom cryptography.
- Contracts for sealed submission, aggregate target, settlement, and payout claims.
- Local web interface with synthetic participants and guided balloons.
- Public proof page separating real testnet proof from simulation.

## Contracts to define before spreading code
- Participant enrollment and baseline commitment.
- Encrypted reading submission with replay protection.
- Aggregate computation and threshold reveal.
- Payout allocation and confidential claim.
- Operator permissions and emergency pause limits.

## Required tests
- Individual reading is never decrypted by operator or UI.
- Aggregate result matches synthetic expected total.
- Replay and double submission fail.
- Double claim fails.
- Target manipulation by operator fails or is publicly detectable.
- Payout goes only to enrolled participant.
- Demo runs with one Ubuntu command and synthetic data.
- FHE proof spike records real testnet transactions or exact blocker evidence.
