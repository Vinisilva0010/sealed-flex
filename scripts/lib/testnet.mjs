// Shared BSC testnet plumbing. Testnet only: the chain id is hard-checked.
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createPublicClient, createWalletClient, http, keccak256, concat, toHex } from "viem";
import { bscTestnet } from "viem/chains";
import { privateKeyToAccount } from "viem/accounts";
import { ZamaSDK } from "@zama-fhe/sdk";
import { node, bscTestnet as fheBscTestnet } from "@zama-fhe/sdk/node";
import { createConfig } from "@zama-fhe/sdk/viem";

export const root = new URL("../../", import.meta.url).pathname;
export const RPC = process.env.BSC_TESTNET_RPC_URL || "https://bsc-testnet.bnbchain.org";
export const FHE_CHAIN = fheBscTestnet;
export const EXECUTOR = "0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08";

export const publicClient = createPublicClient({ chain: bscTestnet, transport: http(RPC) });
export const walletFor = (account) => createWalletClient({ account, chain: bscTestnet, transport: http(RPC) });

export async function assertTestnet() {
  const id = await publicClient.getChainId();
  if (id !== 97) throw new Error(`Refusing to run: chain id ${id} is not BSC testnet (97).`);
}

function deployerKey() {
  const file = process.env.DEPLOYER_KEY_FILE || join(homedir(), ".config", "sealed-flex", "deployer.key");
  if (!existsSync(file)) throw new Error("No disposable wallet yet. Run: node scripts/wallet.mjs");
  return readFileSync(file, "utf8").trim();
}

export const deployer = () => privateKeyToAccount(deployerKey());

/** Synthetic participant and meter keys, derived in memory and never written anywhere. */
export function derived(label) {
  return privateKeyToAccount(keccak256(concat([deployerKey(), toHex(`sealed-flex:${label}`)])));
}

export function sdkFor(account) {
  return new ZamaSDK(
    createConfig({
      chains: [FHE_CHAIN],
      publicClient,
      walletClient: walletFor(account),
      relayers: { [FHE_CHAIN.id]: node() },
    }),
  );
}

export function artifact(file, name) {
  const json = JSON.parse(readFileSync(join(root, "out", file, `${name}.json`), "utf8"));
  return { abi: json.abi, bytecode: json.bytecode.object };
}
