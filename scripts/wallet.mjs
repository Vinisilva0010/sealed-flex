// Creates (once) a disposable testnet-only wallet outside the repository and prints its address.
// The private key is never printed.
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { createPublicClient, formatEther, http } from "viem";
import { bscTestnet } from "viem/chains";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const keyFile = process.env.DEPLOYER_KEY_FILE || join(homedir(), ".config", "sealed-flex", "deployer.key");
if (!existsSync(keyFile)) {
  mkdirSync(dirname(keyFile), { recursive: true, mode: 0o700 });
  writeFileSync(keyFile, generatePrivateKey() + "\n", { mode: 0o600, flag: "wx" });
  chmodSync(keyFile, 0o600);
}
const { address } = privateKeyToAccount(readFileSync(keyFile, "utf8").trim());
const client = createPublicClient({ chain: bscTestnet, transport: http(process.env.BSC_TESTNET_RPC_URL || undefined) });
console.log(`Disposable BSC testnet address: ${address}`);
console.log(`Balance: ${formatEther(await client.getBalance({ address }))} tBNB`);
