// Full sealed round, end to end.
//   node scripts/e2e.mjs local     anvil + cleartext stack (NOT encrypted), for tests
//   node scripts/e2e.mjs testnet   real FHE on BSC testnet; resumable; writes proof/bsc-testnet.json
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { formatEther, parseEther } from "viem";
import { createEnv, root } from "./lib/env.mjs";
import { Round, fixture } from "./lib/round.mjs";

const mode = process.argv[2];
if (!["local", "testnet"].includes(mode)) throw new Error("Usage: node scripts/e2e.mjs local|testnet");
const testnet = mode === "testnet";
const env = await createEnv(mode, { rpcUrl: testnet ? undefined : process.env.LOCAL_RPC_URL });

const stateFile = `${root}.data/testnet-run.json`;
mkdirSync(`${root}.data`, { recursive: true });
const state = testnet && existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, "utf8")) : {};
const save = () => testnet && writeFileSync(stateFile, JSON.stringify(state, null, 2));
const stipend = testnet
  ? BigInt(JSON.parse(readFileSync(`${root}proof/bsc-testnet-estimate.json`, "utf8")).participantStipendWei)
  : undefined;
const round = new Round(env, state, save, { stipend });
const all = fixture.participants.map((_, i) => i);
const log = (msg) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${msg}`);
const check = (ok, what) => {
  if (!ok) throw new Error(`CHECK FAILED: ${what}`);
  log(`ok: ${what}`);
};

if (testnet) {
  const balance = await env.publicClient.getBalance({ address: env.deployer.address });
  // Never start a run that cannot finish: a partial proof wastes the gas it used.
  const estimate = JSON.parse(readFileSync(`${root}proof/bsc-testnet-estimate.json`, "utf8"));
  const required = parseEther(estimate.requiredBalanceTbnb);
  const gasPrice = await env.publicClient.getGasPrice();
  const needed = (required * gasPrice) / BigInt(estimate.gasPriceWei);
  if (!state.round && balance < needed) {
    console.error(
      `Need test BNB: wallet ${env.deployer.address} has ${formatEther(balance)} tBNB, needs ${formatEther(needed)} ` +
        `(short ${formatEther(needed - balance)}). Nothing was sent.\n` +
        "Fund it from a BSC testnet faucet (https://www.bnbchain.org/en/testnet-faucet), then run:\n" +
        "  node scripts/e2e.mjs testnet",
    );
    process.exit(2);
  }
}

log(`deploying and funding (${mode})`);
await round.setup(testnet ? { baselineSeconds: 420, readingSeconds: 7200 } : { baselineSeconds: 3600, readingSeconds: 7200 });

log("sealing baselines");
await Promise.all(all.map((i) => round.submit(i, "baseline")));
log("waiting for the event window");
await env.passTime(state.baselineDeadline);
log("sealing actual readings");
await Promise.all(all.map((i) => round.submit(i, "actual")));

state.replay ??= await round.replayAttempts();
check(state.replay.sameParticipantAgain === "AlreadySubmitted", "replay by the same participant rejected");
check(state.replay.byAnotherParticipant === "BadMeterSignature", "replay by another participant rejected");

await round.close();
log("asking the KMS to decrypt the one public boolean");
const met = await round.resolve();
check(met === true, "collective target met");

for (const i of all) await round.pay(i);
state.doubleClaim ??= await round.doubleClaimAttempt();
check(state.doubleClaim === "AlreadyPaid", "double claim rejected");

for (const i of [0, 3]) check((await round.revealOwnPayout(i)) === round.expectedPayout(i), `participant ${i} decrypts the expected own payout`);
state.outsider ??= await round.outsiderDecryptAttempt();
check(state.outsider === "NotEntitledError", `outsider decryption refused (${state.outsider})`);
save();

const proof = {
  description: testnet
    ? "Real FHE on BSC testnet. Participants, meters, readings and money are synthetic."
    : "LOCAL CLEARTEXT SIMULATION. Not evidence of encryption.",
  checkedAt: new Date().toISOString(),
  chainId: env.chain.id,
  contracts: { round: state.round, factory: state.factory, confidentialToken: state.token, mockUnderlying: state.usdt },
  publicResult: { targetKwh: fixture.targetKwh, targetMet: met, kms: state.kms },
  attacks: { replay: state.replay, doubleClaim: state.doubleClaim, outsiderDecrypt: state.outsider },
  sealedHandles: Object.fromEntries(Object.entries(state.sealed).map(([k, v]) => [k, v.handle])),
  transactions: state.txs,
};
writeFileSync(testnet ? `${root}proof/bsc-testnet.json` : `${root}.data/local-run.json`, JSON.stringify(proof, null, 2) + "\n");
log(`done: ${state.txs.length} transactions`);
process.exit(0);
