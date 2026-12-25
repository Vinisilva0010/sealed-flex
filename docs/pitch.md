# Pitch

**One line.** SealedFlex lets the tenants of an industrial site sell peak-demand reduction together without showing anyone their meter.

**Problem.** A buyer will pay for the site's combined reduction. Proving it today means handing load profiles to a manager or aggregator, and tenants who compete will not: load curves show shifts, output and idle lines.

**Why FHE.** The sum has to be computed over numbers no single party may see. A zero-knowledge proof needs someone who already knows all of them; a trusted enclave moves the trust to hardware and its operator. With Zama's FHEVM the contract adds ciphertexts and the KMS releases one bit.

**How.** Meter-signed sealed baseline and peak reading → contract computes capped savings and their sum, encrypted → one public answer: target met or missed → each unit is paid a confidential amount; only that unit can open it.

**Who pays.** The buyer of the reduction funds a public pool, sized to cover every cap, before any reading exists.

**What is honest about it.** FHE hides readings; it does not make them true. Meter keys, a committed baseline and public caps limit cheating; certified metering is still required. User and demand are hypotheses: no interviews or customers yet.
