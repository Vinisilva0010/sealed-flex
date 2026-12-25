# Design validation — Phase 0

Closed 2026-12-24. Nothing here is validated with real users; hypotheses are labelled.

## First user and why
**The energy manager of a multi-tenant industrial condominium** (hypothesis). The manager sells one block of peak reduction for the whole site. Tenants can be competitors: a load profile reveals shifts, output and idle lines, so they will not hand meter data to the manager or to each other.

The **sponsor** (buyer of the reduction: a retailer, aggregator or utility programme) pays. Why now: peak demand is what demand-response programmes already pay for, and Zama's confidential computation became available on BSC testnet in December 2026. We have no interviews, customers or revenue.

## Money decision
- The sponsor deposits a **public** reward pool before the round: `pool >= pricePerKwh * sum(capKwh)`, so solvency is provable without seeing any reading.
- Each participant's reduction is `min(max(baseline - actual, 0), cap)`, computed encrypted.
- If `sum(reductions) >= target`: each participant is paid `reduction * pricePerKwh`, as a confidential token amount.
- If the target is missed: nobody is paid; the sponsor recovers the pool. No slashing and no participant collateral.
- Operator fee: none in the MVP (a real deployment would take a fee off-chain from the sponsor).
- Unused funds return to the sponsor only after every earned payout has been sent (anyone can trigger payouts). There is no claim window that could expire.

## What stays sealed, what is revealed
| Data | Who can decrypt |
|---|---|
| Baseline, actual reading, individual reduction | nobody (only the contract computes on them) |
| Aggregate reduction | nobody while the round runs. On a met round the sponsor can derive it from the refund (total paid / price) |
| Target met: yes/no | public |
| A participant's payout / balance | that participant |
| Amount returned to the sponsor when the target is met | the sponsor: reveals the **total** paid. A sponsor who enrolled participants they control can subtract those and narrow down the rest |
| Participant addresses, submission times, caps, target, price, pool | public |

The token ledger necessarily handles each payout amount, so the token must be trusted. A participant who later unwraps their exact payout into the public ERC-20 reveals it, and with the public price, their reduction.

Only one boolean is published. CLAUDE.md allows revealing the aggregate; we do not, because with few participants a published total plus colluding peers exposes the rest.

## Baseline and fake readings
FHE hides a reading; it does not make it true. Mitigations:
1. **Meter attestation**: each participant has a meter key, registered publicly and frozen at round creation. The meter encrypts the value and signs (round, chain, participant, kind, ciphertext handle). The contract rejects unsigned values.
2. **Baseline committed first**: the sealed baseline must be submitted before the event window opens; it is write-once.
3. **Public cap** per participant bounds what any false value can earn.
4. Reduction is clamped at zero.
5. The meter signs a measurement time: baselines between a public start time and the event window, actual readings inside it.

The contract cannot tell two signed baselines apart: a meter must sign once per round and kind.

**Limit, stated plainly:** in the demo the meter is a script with a synthetic key. A dishonest meter, or an operator who registers meters they control, is not prevented by cryptography; it needs certified metering hardware and an independent enrolment authority.

## Threat model
| Threat | Response |
|---|---|
| Operator curiosity | no ACL grant on readings, reductions or aggregate to any person |
| Participant fakes a value | meter signature + cap |
| Replay (same ciphertext, other round/participant/kind) | signature binds contract, chain, participant, kind, time; non-empty input proof binds contract and sender |
| Double submission / double claim | per-participant write-once flags |
| Target, price or roster changes mid-round | immutable after deployment |
| Malicious token or look-alike round | rounds come from a factory with one fixed token; meters check `isRound` before encrypting; the round never uses handles returned by the token |
| KMS never answers | after 7 days anyone can cancel the closed round and return the pool. Someone must publish the result (`resolve`, permissionless) within those 7 days or earned payouts are lost |
| Unfair terms | a factory round proves code and token, not fair terms: meters check target, price, cap and their own key before encrypting |
| Operator fakes the result | result is accepted only with KMS signatures (`FHE.checkSignatures`) |
| Payout theft | funds only move to enrolled addresses, or to the sponsor once every earned payout was sent |
| Collusion: n-1 participants learn the last one | only a boolean is public; a round needs at least 3 complete submissions. Participants who also know the sponsor's refund could still infer the last one |
| Probing by re-running rounds with shifting targets | requires fresh meter-signed values each time; visible on chain. Not prevented |
| Metadata | who took part and when is public; no personal data on chain |

## Why FHE
The sum must be computed over values that no single party may see. A ZK proof needs a prover who knows all inputs; a TEE moves trust to hardware and its operator. FHE on the Zama Protocol lets the contract add ciphertexts, with a threshold KMS releasing only the one boolean.

## Sponsor fit
Zama track "Confidential Onchain Finance" on BSC testnet: encrypted inputs, encrypted arithmetic and comparison, public decryption with KMS proof, and ERC-7984 confidential payouts. Removing FHE breaks the product (either readings leak or the sum needs a trusted party).

**Token:** CLAUDE.md names cUSDT. Zama publishes no cUSDT on chain 97, so we deploy a labelled `cUSDTMock` (ERC-7984 wrapper of a test ERC-20). A factory pins one token for all its rounds; another factory could pin the official `cUSDCMock`.

## Competitors
See [research-summary.md](research-summary.md). Difference: multi-party threshold settlement with no trusted aggregator, not a two-party confidential transfer or an auction.

## Proof plan
Real on BSC testnet: encrypted inputs through the hosted relayer, contract aggregation, public decryption of the boolean with KMS signatures, confidential payout, participant's own decryption of the payout, replay and double-claim reverts.
Local only (labelled as such): Foundry tests and the offline demo, which use Zama's cleartext test stack where values are **not** encrypted.
Simulated everywhere: participants, meters, readings, sponsor, money.

## Kill criteria
- Relayer/KMS cannot complete input, computation and public decryption on chain 97.
- No credible baseline mitigation (current answer: partial, documented above).
- Payout amounts visible in practice.
- Demo requires plaintext readings to reach the server or chain.

## Decision
Proceed to the Phase 1 spike. One external dependency: test BNB for the disposable wallet (faucets need a captcha or a mainnet balance).
