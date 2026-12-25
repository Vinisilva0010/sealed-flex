// Gas-free proof against the real BSC testnet stack:
//  1. the hosted Zama relayer encrypts a synthetic value and returns a signed input proof;
//  2. the deployed FHEVMExecutor accepts that proof for the bound (contract, user) via eth_call;
//  3. it rejects the same proof for another contract or user.
// No transaction is sent. Writes proof/bsc-testnet-preflight.json.
import { writeFileSync } from "node:fs";
import { parseAbi } from "viem";
import { createEnv, root } from "./lib/env.mjs";

const EXECUTOR = "0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08"; // BSC testnet FHEVMExecutor
const FHE_UINT64 = 5;
const abi = parseAbi([
  "function verifyInput(bytes32 inputHandle, address callerAddress, bytes inputProof, uint8 inputType) returns (bytes32)",
]);

const { publicClient, fheChain: FHE_CHAIN, deployer, derived, sdkFor } = await createEnv("testnet");
const contract = derived("preflight-contract").address;
const user = derived("preflight-user").address;
const other = derived("preflight-other").address;

const started = Date.now();
const sdk = sdkFor(deployer);
const { encryptedValues, inputProof } = await sdk.encrypt({
  values: [{ type: "euint64", value: 42n }],
  contractAddress: contract,
  userAddress: user,
});
const relayerMs = Date.now() - started;
const handle = encryptedValues[0];

const verify = async (from, caller) => {
  try {
    await publicClient.simulateContract({
      address: EXECUTOR,
      abi,
      functionName: "verifyInput",
      args: [handle, caller, inputProof, FHE_UINT64],
      account: from,
    });
    return "accepted";
  } catch (error) {
    return `rejected (${error.cause?.data?.errorName ?? "revert"})`;
  }
};

const result = {
  description: "Real relayer + real chain 97 executor. eth_call only, no transaction.",
  checkedAt: new Date().toISOString(),
  chainId: FHE_CHAIN.id,
  blockNumber: String(await publicClient.getBlockNumber()),
  relayerUrl: FHE_CHAIN.relayerUrl,
  executor: EXECUTOR,
  contract,
  user,
  handle,
  inputProofBytes: (inputProof.length - 2) / 2,
  inputProof,
  relayerMs,
  boundContractAndUser: await verify(contract, user),
  otherUser: await verify(contract, other),
  otherContract: await verify(other, user),
};
writeFileSync(`${root}proof/bsc-testnet-preflight.json`, JSON.stringify(result, null, 2) + "\n");
const { inputProof: _omit, ...summary } = result;
console.log(summary);
sdk.terminate?.();
const ok =
  result.boundContractAndUser === "accepted" &&
  result.otherUser.startsWith("rejected") &&
  result.otherContract.startsWith("rejected");
process.exit(ok ? 0 : 1);
