# Research summary

Re-checked 2026-12-24 (America/Sao_Paulo). Re-verify before submission.

## Official rules

| Fact | Source |
|---|---|
| Track "Zama — Confidential Onchain Finance": build a confidential onchain finance app with the Zama Protocol on BNB Smart Chain testnet; confidentiality must be essential. | https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon |
| Deadline 2027-01-15 23:59 UTC (20:59 America/Sao_Paulo). | same |
| Judging: use case; confidentiality design (what stays encrypted, who can decrypt); functionality on BSC testnet; UX; mainnet readiness. | same, and https://www.zama.org/post/zama-developer-program-mainnet-season-6-build-confidential-finance-on-bnb-chain |
| Deliverables: contract and frontend code, working demo website, documentation, 3-minute video, X thread/post. | same two pages |
| Zama track prizes: 10,000 cUSDT, up to 5 winners (3,500 / 2,500 / 2,000 / 1,000 / 1,000, described as a proposed split). | same two pages |

Note: the official video is **3 minutes**. CLAUDE.md asks for a 90-second demo; we will keep a 90-second cut and a 3-minute submission video script.

## Zama Protocol on BSC testnet (chain 97)

Source: https://docs.zama.org/protocol/solidity-guides/foundry/reference/chains-and-rpc, https://github.com/zama-ai/sdk/pull/944, https://docs.zama.org/protocol/changelog

- FHEVM v0.14 testnet. Relayer: `https://relayer.testnet.zama.org`. Gateway chain id 10901.
- ACL `0x9Adac873Ae2f737AF011f0778305Cff0B220ac36`, FHEVMExecutor `0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08`, KMSVerifier `0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB`, InputVerifier `0xDd378841F0125656b97818d9d371e1027Df4c424`.
- `@fhevm/solidity@0.14.9` resolves chain 97 in `ZamaConfig` (checked in the published package).
- On-chain confidential wrapper registry `0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43` lists only `cUSDCMock` (`0xbD875FBC6048461f703691793049Da082CeF9e78`), checked by `eth_call` on 2026-12-24. No cUSDT is published on chain 97.

## Competition

- Many Zama-on-BNB entries are sealed-bid auctions, OTC desks, payroll/invoice and escrow apps (public GitHub search). One adjacent entry, EgePay-BNB (https://github.com/emresensoy/egepay-bnb), does encrypted EV charging billing. No demand-response or multi-party peak aggregation entry was found; that is an absence of search results, not proof.
- Established demand-response aggregators (for example Enel X, CPower, Voltus) and Brazil's ONS/CCEE demand response programme rely on a trusted party that sees each site's meter data.
- Baseline inflation is a documented incentive problem in demand response (https://arxiv.org/pdf/1712.07742, https://arxiv.org/pdf/1909.12349).
