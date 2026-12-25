// Drives one SealedRound. Readings are never logged or returned; only ciphertext handles are.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseAbi, parseEther, parseEventLogs } from "viem";
import { root } from "./env.mjs";

export const KIND = { baseline: 0, actual: 1 };
export const STATES = ["Created", "Open", "Closed", "Resolved", "Cancelled"];
export const fixture = JSON.parse(readFileSync(join(root, "fixtures/synthetic/round.json"), "utf8"));

export function artifact(file, name) {
  const json = JSON.parse(readFileSync(join(root, "out", file, `${name}.json`), "utf8"));
  return { abi: json.abi, bytecode: json.bytecode.object };
}

const token = artifact("MockTokens.sol", "ConfidentialUSDTMock");
const usdt = artifact("MockTokens.sol", "MockUSDT");
export const roundArtifact = artifact("SealedRound.sol", "SealedRound");
const factory = artifact("SealedRoundFactory.sol", "SealedRoundFactory");
const erc20 = parseAbi(["function approve(address,uint256) returns (bool)", "function mint(address,uint256)"]);
const DEFAULT_STIPEND = parseEther("0.0006"); // local chains; testnet passes the measured value

export class Round {
  /** @param state plain JSON object, saved by `save` after every step so runs can resume. */
  constructor(env, state = {}, save = () => {}, { stipend = DEFAULT_STIPEND, targetKwh = fixture.targetKwh } = {}) {
    this.stipend = stipend;
    this.targetKwh = targetKwh;
    this.env = env;
    this.state = state;
    this.save = save;
    state.txs ??= [];
    state.sealed ??= {};
    state.runId ??= `${Date.now()}`;
    this.participants = fixture.participants.map((p, i) => ({
      ...p,
      account: env.derived(`${state.runId}:participant:${i}`),
      meter: env.derived(`${state.runId}:meter:${i}`),
    }));
  }

  async #send(step, account, request) {
    const { publicClient, walletFor } = this.env;
    // Headroom over the estimate: FHE handles depend on the block, so gas can differ between
    // estimation and execution. Only gas actually used is charged.
    const gas = ((await publicClient.estimateContractGas({ ...request, account })) * 13n) / 10n;
    const hash = await walletFor(account).writeContract({ ...request, gas });
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") {
      const { gas } = await publicClient.getTransaction({ hash });
      throw new Error(`${step} failed on chain: ${hash} (gas used ${receipt.gasUsed} of limit ${gas})`);
    }
    this.state.txs.push({ step, hash, block: Number(receipt.blockNumber), gasUsed: Number(receipt.gasUsed) });
    this.save();
    return hash;
  }

  async #deploy(step, { abi, bytecode }, args) {
    const { publicClient, walletFor, deployer } = this.env;
    const hash = await walletFor(deployer).deployContract({ abi, bytecode, args });
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") throw new Error(`${step} failed: ${hash}`);
    this.state.txs.push({ step, hash, block: Number(receipt.blockNumber), gasUsed: Number(receipt.gasUsed) });
    this.save();
    return receipt.contractAddress;
  }

  read(functionName, args = [], address = this.state.round, abi = roundArtifact.abi) {
    return this.env.publicClient.readContract({ address, abi, functionName, args });
  }

  async setup({ baselineSeconds, readingSeconds }) {
    const { env, state } = this;
    const { deployer } = env;
    state.usdt ??= await this.#deploy("deploy MockUSDT", usdt, []);
    state.token ??= await this.#deploy("deploy cUSDTMock", token, [state.usdt]);
    state.factory ??= await this.#deploy("deploy SealedRoundFactory", factory, [state.token]);

    if (!state.round) {
      const now = Number((await env.publicClient.getBlock()).timestamp);
      state.baselineDeadline = now + baselineSeconds;
      state.readingDeadline = now + readingSeconds;
      const terms = {
        targetKwh: BigInt(this.targetKwh),
        pricePerKwh: BigInt(fixture.pricePerKwhTokenUnits),
        baselineStart: now - 86400,
        baselineDeadline: state.baselineDeadline,
        readingDeadline: state.readingDeadline,
      };
      const roster = this.participants.map((p) => ({
        participant: p.account.address,
        meter: p.meter.address,
        capKwh: BigInt(p.capKwh),
      }));
      const { request } = await env.publicClient.simulateContract({
        address: state.factory,
        abi: factory.abi,
        functionName: "createRound",
        args: [terms, roster],
        account: deployer,
      });
      // Take the address from our own receipt: the factory is public, so a prediction can be front-run.
      const hash = await this.#send("create round", deployer, request);
      const { logs } = await env.publicClient.getTransactionReceipt({ hash });
      state.round = parseEventLogs({ abi: factory.abi, eventName: "RoundCreated", logs })[0].args.round;
      this.save();
    }

    if (Number(await this.read("state")) === 0) {
      const pool = await this.read("requiredPool");
      await this.#send("mint pool (mock)", deployer, { address: state.usdt, abi: erc20, functionName: "mint", args: [deployer.address, pool] });
      await this.#send("approve pool", deployer, { address: state.usdt, abi: erc20, functionName: "approve", args: [state.round, pool] });
      await this.#send("fund round", deployer, { address: state.round, abi: roundArtifact.abi, functionName: "fund" });
    }
    for (const p of this.participants) await env.fundGas(p.account.address, this.stipend);
  }

  /** What the simulated meter does: encrypt for (round, participant) and sign the ciphertext handle. */
  async seal(i, kind) {
    const key = `${i}:${kind}`;
    if (!this.state.sealed[key]) {
      const p = this.participants[i];
      // The meter refuses to encrypt for anything the known factory did not create.
      if (!(await this.read("isRound", [this.state.round], this.state.factory, factory.abi))) {
        throw new Error("Meter refused: this round was not created by the SealedFlex factory.");
      }
      // ...and checks that the public terms are the ones it enrolled for.
      const [, meterAddress, capKwh] = await this.read("enrollmentOf", [p.account.address]);
      if (
        meterAddress !== p.meter.address ||
        capKwh !== BigInt(p.capKwh) ||
        (await this.read("targetKwh")) !== BigInt(this.targetKwh) ||
        (await this.read("pricePerKwh")) !== BigInt(fixture.pricePerKwhTokenUnits)
      ) {
        throw new Error("Meter refused: round terms differ from the enrolment.");
      }
      const value = BigInt(kind === "baseline" ? p.baselineKwh : p.actualKwh);
      const { timestamp } = await this.env.publicClient.getBlock();
      const measuredAt = kind === "baseline" ? Math.min(Number(timestamp), this.state.baselineDeadline) : Number(timestamp);
      const { encryptedValues, inputProof } = await this.env.sdkFor(this.env.deployer).encrypt({
        values: [{ type: "euint64", value }],
        contractAddress: this.state.round,
        userAddress: p.account.address,
      });
      const signature = await p.meter.signTypedData({
        domain: { name: "SealedFlex", version: "1", chainId: this.env.chain.id, verifyingContract: this.state.round },
        types: {
          Reading: [
            { name: "participant", type: "address" },
            { name: "kind", type: "uint8" },
            { name: "handle", type: "bytes32" },
            { name: "measuredAt", type: "uint48" },
          ],
        },
        primaryType: "Reading",
        message: { participant: p.account.address, kind: KIND[kind], handle: encryptedValues[0], measuredAt },
      });
      this.state.sealed[key] = { handle: encryptedValues[0], inputProof, measuredAt, signature };
      this.save();
    }
    return this.state.sealed[key];
  }

  #submitRequest(sealed, kind) {
    return {
      address: this.state.round,
      abi: roundArtifact.abi,
      functionName: "submit",
      args: [KIND[kind], sealed.handle, sealed.inputProof, sealed.measuredAt, sealed.signature],
    };
  }

  async submit(i, kind) {
    const p = this.participants[i];
    const flag = kind === "baseline" ? "hasBaseline" : "hasActual";
    const sealed = await this.seal(i, kind);
    if (!(await this.read(flag, [p.account.address]))) {
      await this.#send(`seal ${kind} ${p.label}`, p.account, this.#submitRequest(sealed, kind));
    }
    return sealed.handle;
  }

  /** eth_call an operation that must fail and return the contract's error name. */
  async expectRevert(account, request) {
    try {
      await this.env.publicClient.simulateContract({ ...request, account });
    } catch (error) {
      const reverted = error.walk?.((e) => e.data?.errorName);
      if (reverted) return reverted.data.errorName;
      throw error;
    }
    throw new Error("ATTACK SUCCEEDED: the call should have reverted.");
  }

  async replayAttempts(i = 0, kind = "actual") {
    const sealed = await this.seal(i, kind);
    const request = this.#submitRequest(sealed, kind);
    const thief = this.participants[(i + 1) % this.participants.length];
    return {
      sameParticipantAgain: await this.expectRevert(this.participants[i].account, request),
      byAnotherParticipant: await this.expectRevert(thief.account, request),
    };
  }

  async close() {
    if (Number(await this.read("state")) === 1) {
      await this.#send("close round", this.env.deployer, { address: this.state.round, abi: roundArtifact.abi, functionName: "close" });
    }
    return this.read("targetMetHandle");
  }

  /** Public decryption of the single boolean; the contract verifies the KMS signatures. */
  async resolve() {
    if (Number(await this.read("state")) === 2) {
      const handle = await this.read("targetMetHandle");
      const result = await this.env.sdkFor(this.env.deployer).decryption.decryptPublicValues([handle]);
      const met = Boolean(result.clearValues[handle]);
      this.state.kms = { handle, met, abiEncodedClearValues: result.abiEncodedClearValues, decryptionProof: result.decryptionProof };
      await this.#send("publish result (KMS proof)", this.env.deployer, {
        address: this.state.round,
        abi: roundArtifact.abi,
        functionName: "resolve",
        args: [met, result.decryptionProof],
      });
    }
    return this.read("targetMet");
  }

  async pay(i) {
    const p = this.participants[i];
    const request = { address: this.state.round, abi: roundArtifact.abi, functionName: "pay", args: [p.account.address] };
    if (!(await this.read("paid", [p.account.address]))) await this.#send(`confidential payout ${p.label}`, this.env.deployer, request);
    return this.read("payoutOf", [p.account.address]);
  }

  async refund() {
    await this.#send("return pool to sponsor", this.env.deployer, { address: this.state.round, abi: roundArtifact.abi, functionName: "refund" });
  }

  async doubleClaimAttempt(i = 0) {
    return this.expectRevert(this.env.deployer, {
      address: this.state.round,
      abi: roundArtifact.abi,
      functionName: "pay",
      args: [this.participants[i].account.address],
    });
  }

  /** The participant decrypts their own payout with their own signature. */
  async revealOwnPayout(i) {
    const handle = await this.read("payoutOf", [this.participants[i].account.address]);
    const values = await this.env.sdkFor(this.participants[i].account).decryption.decryptValues([
      { encryptedValue: handle, contractAddress: this.state.round },
    ]);
    return values[handle];
  }

  /** What an outsider gets when asking for someone else's payout. Must be refused. */
  async outsiderDecryptAttempt(i = 0, outsider = 1) {
    const handle = await this.read("payoutOf", [this.participants[i].account.address]);
    try {
      await this.env.sdkFor(this.participants[outsider].account).decryption.decryptValues([
        { encryptedValue: handle, contractAddress: this.state.round },
      ]);
    } catch (error) {
      // Only an authorization refusal counts: a network failure must not look like privacy.
      if (error.name !== "NotEntitledError") throw error;
      return error.name;
    }
    throw new Error("ATTACK SUCCEEDED: an outsider decrypted a payout.");
  }

  /** Expected payout in token units, from the public synthetic fixture. Used only to check results. */
  expectedPayout(i) {
    const p = this.participants[i];
    const reduction = Math.min(Math.max(p.baselineKwh - p.actualKwh, 0), p.capKwh);
    return BigInt(reduction) * BigInt(fixture.pricePerKwhTokenUnits);
  }
}
