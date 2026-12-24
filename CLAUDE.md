# SealedFlex

## Language and commits — hard rules, no exceptions
Everything in English: UI, code identifiers/comments where sensible, docs, agent/skill files, commit messages, PR title/body, issues, user-facing logs, and final report. Portuguese only for a verbatim quote or a clearly labeled PT-BR customer-facing copy file.
Commit constantly: after each small verified step, before risky or long work, at every phase gate, and whenever tests pass. Push after each milestone commit. Never accumulate a huge uncommitted diff. English imperative commit messages. Update PROGRESS.md in the same commit when state changes.

You are the orchestrator/tech lead. Build in phases, save credit, and prove each milestone. The owner only runs one command and judges the delivery.

## Product
SealedFlex lets factories and condominiums sell peak-demand reduction without exposing individual consumption. Each participant submits an encrypted meter reading, a Zama FHE contract on BNB Chain testnet aggregates without decrypting individual readings, reveals only whether the collective target was met, and pays each participant in confidential cUSDT. Privacy is the mechanism, not decoration: without FHE, either individual consumption leaks or nobody trusts the sum.
Hackathon: BNB Chain Privacy, Zama track. Deadline: 2027-01-15 20:59 America/Sao_Paulo. Prize context: US$65,000 base across 9 tracks; Zama track 10,000 cUSDT for up to 5 winners. Verify official rules again before submission.

## Mandatory order
1. Phase 0: design validation before product code. Read docs/design-validation.md and docs/research-summary.md. Close user, money decision, threat model, competitor, scoring fit, and kill criteria.
2. Phase 1: FHE proof spike first. Official Zama/BNB docs only. Prove encrypted input, aggregate, threshold reveal, and confidential payout path on BSC testnet relayer/KMS, or record the exact blocker with evidence. Do not build a pretty simulation if FHE does not work.
3. Phase 2: contracts and tests. Encrypted readings, aggregate target, payout, replay/double-claim protection, operator limits.
4. Phase 3: interface with guided balloons. A new visitor understands sealed reading -> aggregate -> target -> confidential payout in under 1 minute.
5. Phase 4: attacks, evals, accessibility, visual gate, public proof page separating real testnet proof from simulation.
6. Phase 5: 90-second demo, pitch, submission package, final report before the deadline.
Do not skip gates. No generic dashboard, scanner, chat, tracker, or privacy-washing.

## Agents and credit
You orchestrate. One writer at a time. Reviewers are read-only and see contract, diff, tests, and evidence, not the author's reasoning. Use a subagent only to isolate noise or create independent review. Small coupled work: do it directly. At most two readers in parallel. Never a swarm, never two writers on the same file.
Handoff: maximum 60 lines with objective, files/evidence, risk, next step. Read only what the phase needs. Preload at most one skill per subagent. Cheap model for exploration/mechanical QA; strong model only for architecture, security, FHE risk, and adversarial milestone review.
Targeted tests during work; full suite/build at milestone close. Short logs. If context/usage tightens, checkpoint commit and update PROGRESS.md.

## Security
Public repo: everything committed is public forever. No secrets, keys, tokens, passwords, real meter data, personal data, or information from other projects. Testnet only, disposable wallet only, no mainnet, no real funds, no external account creation, no spending.
Meter readings are sensitive even when encrypted: minimize metadata, never log plaintext, never put personal data in URLs/logs/proof. Operator must not be able to decrypt individual readings or fake the aggregate. Replay, double submission, double claim, target manipulation, and payout theft need tests.

## Design
Identity: sealed meter room. Warm utility-bill paper, deep teal ink, amber peak warning, sealed-envelope folds, one large aggregate dial, individual readings shown only as locked seals. Heavy readable type, large tabular numbers. Signature mechanism: sealed readings on the left, FHE aggregate chamber in the center, collective target and confidential payout on the right. First screen is the working tool with a “How it works” guided balloon tour.
Banned: generic dark dashboard, neon, dark punk, plain gray cards, hero plus box plus button, tiny text, any screen that does not explain in 3 seconds what stays sealed and what gets revealed.

## Visual gate
Before declaring interface work done: open the real interface in a browser, screenshot desktop and mobile of the first screen with the guide open, one sealed submission, and the aggregate/payout proof; look at the images; fix clipping, overlap, unreadable numbers, and generic elements; only then commit. Record screenshot paths in the milestone report.

## Owner command
One Ubuntu command, no manual env for the demo:
./scripts/dev.sh
It prepares dependencies if missing, starts locally with synthetic participants, and prints the URL. If it fails, the error states the exact next command. Never open on an unexplained error screen.

## Git and delivery
Branch feat/sealed-flex-mvp. Frequent English commits, push after each milestone, draft PR when remote exists. No merge without owner order. No submission, account creation, spending, or outreach without owner approval.
Stop only on defined blockers: repo access failure, impossible Ubuntu command, secret/real-data risk, official FHE/testnet blocker proven with evidence, product decision that changes user/prize track/responsibility, or failed gate without a safe fix. Record the exact blocker in PROGRESS.md.
