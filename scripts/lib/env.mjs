// The two places a round can run. "testnet" is real FHE on BSC testnet; "local" is an anvil node with
// Zama's CLEARTEXT stack: same contracts and SDK calls, but nothing is actually encrypted.
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createPublicClient, createWalletClient, concat, http, keccak256, parseEther, toHex } from "viem";
import { bscTestnet, foundry } from "viem/chains";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { MemoryStorage, ZamaSDK } from "@zama-fhe/sdk";
import { cleartext } from "@zama-fhe/sdk/cleartext";
import { anvil as fheAnvil } from "@zama-fhe/sdk/chains";
import { node, bscTestnet as fheBscTestnet } from "@zama-fhe/sdk/node";
import { createConfig } from "@zama-fhe/sdk/viem";

export const root = new URL("../../", import.meta.url).pathname;

/** "fork" is a local anvil fork of BSC testnet used only to measure gas: nothing it sends leaves the machine. */
export async function createEnv(mode, { rpcUrl } = {}) {
  const local = mode === "local";
  const simulated = local || mode === "fork";
  const rpc = rpcUrl || (simulated ? "http://127.0.0.1:8545" : process.env.BSC_TESTNET_RPC_URL || "https://bsc-testnet.bnbchain.org");
  if (simulated && !/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(rpc)) throw new Error(`${mode} mode needs a local node.`);
  const chain = local ? foundry : bscTestnet;
  // The @fhevm/forge cleartext stack signs under its own EIP-712 domain, not the SDK preset's.
  const fheChain = local
    ? {
        ...fheAnvil,
        network: rpc,
        gatewayChainId: 100733346448153,
        verifyingContractAddressInputVerification: "0x6189F6c0c3E40B4a3c72ec86262295D78d845297",
        verifyingContractAddressDecryption: "0xEaaA2FC6BC259dF015Aa7Dc8e59e0B67df622721",
      }
    : { ...fheBscTestnet, network: rpc };
  const publicClient = createPublicClient({ chain, transport: http(rpc), pollingInterval: local ? 100 : 2000 });

  const chainId = await publicClient.getChainId();
  if (chainId !== chain.id) throw new Error(`Refusing to run: expected chain ${chain.id}, got ${chainId}.`);

  let master;
  if (simulated) {
    master = generatePrivateKey(); // throwaway, lives only in this process
  } else {
    const file = process.env.DEPLOYER_KEY_FILE || join(homedir(), ".config", "sealed-flex", "deployer.key");
    if (!existsSync(file)) throw new Error("No disposable wallet yet. Run: node scripts/wallet.mjs");
    master = readFileSync(file, "utf8").trim();
  }

  const walletFor = (account) => createWalletClient({ account, chain, transport: http(rpc) });
  const setBalance = (address) =>
    publicClient.request({ method: "anvil_setBalance", params: [address, toHex(parseEther("10"))] });
  const deployer = privateKeyToAccount(master);
  if (simulated) await setBalance(deployer.address);

  return {
    mode,
    chain,
    fheChain,
    publicClient,
    walletFor,
    deployer,
    /** Synthetic participant and meter keys, derived in memory and never written anywhere. */
    derived: (label) => privateKeyToAccount(keccak256(concat([master, toHex(`sealed-flex:${label}`)]))),
    sdkFor: (account) =>
      new ZamaSDK(
        createConfig({
          chains: [fheChain],
          publicClient,
          walletClient: walletFor(account),
          storage: new MemoryStorage(),
          relayers: { [fheChain.id]: local ? cleartext() : node() },
        }),
      ),
    async fundGas(address, amount) {
      if (simulated) return setBalance(address);
      if ((await publicClient.getBalance({ address })) >= amount) return;
      const hash = await walletFor(deployer).sendTransaction({ to: address, value: amount });
      await publicClient.waitForTransactionReceipt({ hash });
    },
    /** Move past a deadline: instantly on anvil, by waiting on testnet. */
    async passTime(timestamp) {
      const now = async () => Number((await publicClient.getBlock()).timestamp);
      if (simulated) {
        if ((await now()) <= timestamp) {
          await publicClient.request({ method: "evm_setNextBlockTimestamp", params: [timestamp + 1] });
          await publicClient.request({ method: "evm_mine", params: [] });
        }
        return;
      }
      while ((await now()) <= timestamp) await new Promise((r) => setTimeout(r, 3000));
    },
  };
}
