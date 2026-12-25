# Submission package

Deadline 2027-01-15 23:59 UTC (20:59 America/Sao_Paulo). **Nothing is submitted or posted without owner approval.** Rules and sources: [research-summary.md](research-summary.md); re-check them before submitting.

| Required | State |
|---|---|
| Contract and frontend code | ready on branch `feat/sealed-flex-mvp` |
| Deployed on BSC testnet | **done 2026-12-25**: 27 transactions, 200 kWh target met, KMS boolean reveal, six confidential payouts ([proof/bsc-testnet.json](../proof/bsc-testnet.json), [round contract](https://testnet.bscscan.com/address/0x1B2B1a426d5796B5a9aad5192b16B1047d6989D7), [publish result](https://testnet.bscscan.com/tx/0x4ae0a8002fc66c524daa52c4964f93b0c7c8f71235fd54d5a657968b95ec032b)) |
| Working demo on a website | **missing**: the demo runs locally only |
| Documentation | README, design validation, proof page |
| 3-minute video | script ready ([demo-script.md](demo-script.md)); not recorded |
| X thread or post | draft ([x-thread.md](x-thread.md)); not posted |
| Pitch | [pitch.md](pitch.md) |

## Owner decisions needed
1. **Demo website.** The local demo needs a running chain, so it cannot be hosted as static files. Options: (a) host the Node demo on a small server (needs an account, possibly money); (b) publish a static page that shows the testnet transactions from proof/bsc-testnet.json; (c) both. Nothing will be created without approval.
2. **Video:** who narrates and records the 3-minute video.
3. **X post:** approve the draft in [x-thread.md](x-thread.md) before posting.
4. Confirm the labelled `cUSDTMock` instead of Zama's `cUSDCMock`.
5. **Submit** only with owner approval before the deadline. Participants, meters, readings and money in the proof are synthetic; the interface demo is a cleartext simulation.
