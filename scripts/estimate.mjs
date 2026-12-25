// What does `npm run proof:testnet` cost? Spends nothing.
// Replays the run on a local anvil fork of BSC testnet, against the deployed Zama contracts, with real
// input proofs from the hosted relayer. Only KMS decryption cannot run on a fork: `resolve` uses the gas
// measured on the local cleartext stack, and the result is then written into the fork so `pay` can run.
// Writes proof/bsc-testnet-estimate.json.
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createPublicClient, formatEther, http, pad, toHex } from "viem";
import { createEnv, root } from "./lib/env.mjs";
import { Round, fixture, roundArtifact } from "./lib/round.mjs";

const upstream = process.env.BSC_TESTNET_RPC_URL || "https://bsc-testnet-rpc.publicnode.com";
const port = process.env.ANVIL_PORT || "8630";
const rpcUrl = `http://127.0.0.1:${port}`;
const TRANSFER_GAS = 21_000n;
const HEADROOM = (gas) => (gas * 13n) / 10n;

const real = createPublicClient({ transport: http(upstream) });
const gasPrice = await real.getGasPrice();

const anvil = spawn(`${root}scripts/foundry.sh`, ["anvil", "--silent", "--port", port, "--fork-url", upstream], { stdio: "inherit" });
try {
  const probe = createPublicClient({ transport: http(rpcUrl, { retryCount: 0 }) });
  for (let i = 0; ; i++) {
    try {
      await probe.getChainId();
      break;
    } catch (error) {
      if (i > 100) throw error;
      await new Promise((r) => setTimeout(r, 200));
    }
  }

  const env = await createEnv("fork", { rpcUrl });
  const state = {};
  const round = new Round(env, state);
  const all = fixture.participants.map((_, i) => i);
  console.log("deploying and funding on the fork");
  await round.setup({ baselineSeconds: 3600, readingSeconds: 7200 });
  console.log("requesting real input proofs from the relayer and sealing baselines");
  await Promise.all(all.map((i) => round.seal(i, "baseline")));
  for (const i of all) await round.submit(i, "baseline");
  await env.passTime(state.baselineDeadline);
  console.log("sealing actual readings");
  await Promise.all(all.map((i) => round.seal(i, "actual")));
  for (const i of all) await round.submit(i, "actual");
  await round.close();

  // Slot 2 of SealedRound packs `state` (byte 0) and `targetMet` (byte 1).
  const slot = pad("0x02");
  const packed = BigInt(await env.publicClient.getStorageAt({ address: state.round, slot }));
  const resolved = (packed & ~0xffffn) | 0x0103n; // state = Resolved, targetMet = true
  await env.publicClient.request({ method: "anvil_setStorageAt", params: [state.round, slot, pad(toHex(resolved))] });
  if (!(await round.read("targetMet", [], state.round, roundArtifact.abi))) throw new Error("storage layout changed");
  console.log("paying on the fork");
  for (const i of all) await round.pay(i);

  const local = JSON.parse(readFileSync(`${root}.data/local-run.json`, "utf8"));
  const resolveGas = local.transactions.find((t) => t.step.startsWith("publish result"))?.gasUsed;
  if (!resolveGas) throw new Error("Run `npm run e2e` first: it measures `resolve`.");

  const steps = state.txs.map((t) => ({ step: t.step, gas: t.gasUsed, source: "fork of BSC testnet" }));
  const at = steps.findIndex((s) => s.step.startsWith("confidential payout"));
  steps.splice(at, 0, { step: "publish result (KMS proof)", gas: resolveGas, source: "local cleartext stack" });

  // What each account must hold: participants are funded by the deployer for their own two submissions.
  const perParticipant = fixture.participants.map((p) =>
    steps.filter((s) => s.step === `seal baseline ${p.label}` || s.step === `seal actual ${p.label}`)
      .reduce((sum, s) => sum + BigInt(s.gas), 0n),
  );
  const participantGas = perParticipant.reduce((a, b) => (a > b ? a : b));
  const stipend = HEADROOM(participantGas) * gasPrice;
  const total = steps.reduce((sum, s) => sum + BigInt(s.gas), 0n) + TRANSFER_GAS * BigInt(all.length);
  const spent = total * gasPrice;
  const deployerGas = steps.filter((s) => !s.step.startsWith("seal ")).reduce((sum, s) => sum + BigInt(s.gas), 0n) + TRANSFER_GAS * BigInt(all.length);
  // Required balance: deployer's own gas plus six stipends, plus 15% for gas variation between runs.
  const required = ((deployerGas * gasPrice + stipend * BigInt(all.length)) * 115n) / 100n;

  const result = {
    description: "Cost of `npm run proof:testnet`. No transaction was sent to BSC testnet.",
    checkedAt: new Date().toISOString(),
    gasPriceWei: String(gasPrice),
    totalGas: Number(total),
    expectedSpendTbnb: formatEther(spent),
    requiredBalanceTbnb: formatEther(required),
    participantGas: Number(participantGas),
    participantStipendWei: String(stipend),
    steps,
  };
  writeFileSync(`${root}proof/bsc-testnet-estimate.json`, JSON.stringify(result, null, 2) + "\n");
  console.table(steps);
  console.log({ totalGas: result.totalGas, gasPriceWei: result.gasPriceWei, spend: result.expectedSpendTbnb, requiredBalance: result.requiredBalanceTbnb });
} finally {
  anvil.kill();
}
process.exit(0);
