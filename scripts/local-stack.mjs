// Installs Zama's CLEARTEXT stack (nothing is encrypted) on a running anvil node.
// @fhevm/forge 0.14.1 mirrors its *forge-only* implementations (they call cheatcodes) onto anvil, where
// every FHE call then reverts. After its install we point those four proxies at the plain variants that
// ship in the same package.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createPublicClient, createWalletClient, http, pad } from "viem";
import { foundry } from "viem/chains";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { root } from "./lib/env.mjs";

const rpc = process.env.LOCAL_RPC_URL || "http://127.0.0.1:8545";
const forge = `${root}scripts/foundry.sh`;
execFileSync(forge, ["forge", "test", "--match-contract", "LocalStackTest"], {
  cwd: root,
  env: { ...process.env, LOCAL_STACK: "1", ANVIL_RPC_URL: rpc },
  stdio: ["ignore", "ignore", "inherit"],
});

const publicClient = createPublicClient({ chain: foundry, transport: http(rpc), pollingInterval: 100 });
if ((await publicClient.getChainId()) !== foundry.id) throw new Error("local-stack only runs against anvil (31337)");
const account = privateKeyToAccount(generatePrivateKey());
await publicClient.request({ method: "anvil_setBalance", params: [account.address, "0x8ac7230489e80000"] });
const wallet = createWalletClient({ account, chain: foundry, transport: http(rpc) });

const bytecode = readFileSync(`${root}node_modules/@fhevm/forge/src/_host/_internal/LocalHostBytecode.sol`, "utf8");
const ERC1967_IMPLEMENTATION = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";
const proxies = {
  CLEARTEXT_ACL_CREATION_CODE: "0x50157CFfD6bBFA2DECe204a89ec419c23ef5755D",
  CLEARTEXT_FHEVM_EXECUTOR_CREATION_CODE: "0xe3a9105a3a932253A70F126eb1E3b589C643dD24",
  CLEARTEXT_HCU_LIMIT_CREATION_CODE: "0x233ff88A48c172d29F675403e6A8e302b0F032D9",
  CLEARTEXT_ARITHMETIC_CREATION_CODE: "0xded0D2a71268DC12622BdD1b55d68a1CB5662327",
};
for (const [name, proxy] of Object.entries(proxies)) {
  const match = bytecode.match(new RegExp(`constant ${name}\\b[^;]*?hex"([0-9a-fA-F]+)"`));
  if (!match) throw new Error(`creation code ${name} not found in @fhevm/forge`);
  const hash = await wallet.sendTransaction({ data: `0x${match[1]}` });
  const { contractAddress } = await publicClient.waitForTransactionReceipt({ hash });
  await publicClient.request({
    method: "anvil_setStorageAt",
    params: [proxy, ERC1967_IMPLEMENTATION, pad(contractAddress)],
  });
}
console.log("Local CLEARTEXT FHEVM stack ready (simulation, not encrypted).");
