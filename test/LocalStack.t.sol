// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {TestFhevm} from "@fhevm/forge/TestFhevm.sol";

/// Not a unit test: when LOCAL_STACK=1, installs Zama's CLEARTEXT stack on a running anvil node
/// for the offline demo. Values on that node are NOT encrypted.
contract LocalStackTest is TestFhevm {
    function test_installCleartextStackOnAnvil() public {
        if (!vm.envOr("LOCAL_STACK", false)) return;
        fhevm.createSelectFork(getFhevmChain("anvil"));
    }
}
