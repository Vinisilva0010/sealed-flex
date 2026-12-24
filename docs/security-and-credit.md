# Security and credit

## Language and commits — hard rules, no exceptions
Everything in English. Commit constantly after each small verified step, before risky or long work, at every phase gate, and whenever tests pass. Push after each milestone commit. Never accumulate a huge uncommitted diff. English imperative commit messages. Update PROGRESS.md in the same commit when state changes.

## Security
Public repo means public forever. No secrets, keys, tokens, passwords, real meter data, personal data, or other-project information. Testnet only, disposable wallet, pinned official dependencies, lockfiles, no curl | sh. Never log plaintext readings.

## Credit
One orchestrator, one writer at a time, read-only reviewers. Subagent only when it isolates noise or creates independent review. Handoff maximum 60 lines. State in files. Short agent descriptions. At most one preloaded skill per subagent. Cheap model for exploration/mechanical QA; strong model only for architecture, security, FHE risk, and adversarial review.
Targeted tests during work; full suite/build at milestone close. Desktop/mobile screenshots at the visual gate. Checkpoint commit if usage tightens.
