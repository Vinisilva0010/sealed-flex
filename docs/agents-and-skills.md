# Agents and skills

A skill is a procedure loaded when needed. A subagent is a separate-context worker returning a short summary. CLAUDE.md holds only short always-true rules.

Tricks that matter:
- Short trigger-rich subagent descriptions, because descriptions consume context.
- Least-privilege tools: reviewers cannot edit away evidence.
- One writer at a time; independent read-only reviewers may run in parallel.
- Reviewer sees contract, diff, tests, and evidence, not author reasoning.
- Short handoffs and state in files, not giant conversation memory.
- Verification skill: run the real app, screenshot, look, fix.
- Feature map with executable proof per item.
- Model by risk: cheap explores/tests, strong decides architecture/security/FHE/adversarial gates.

Roles: cto-architecture, product-validation, tech-lead-contracts, builder, interface-designer, security-privacy, qa-evals, adversarial-reviewer.
Skills: sealed-flex-core, fhe-proof-spike, sealed-aggregate-payout, baseline-anti-gaming, sealed-meter-room-art, visual-gate, credit-handoff, hackathon-submission.
