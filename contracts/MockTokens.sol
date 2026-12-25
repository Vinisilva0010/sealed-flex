// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {FHE} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";
import {ERC7984ERC20Wrapper} from "@openzeppelin/confidential-contracts/token/ERC7984/extensions/ERC7984ERC20Wrapper.sol";

/// @notice TESTNET MOCK. Anyone can mint. It has no value and is not Tether's USDT.
contract MockUSDT is ERC20("Mock USDT (SealedFlex testnet)", "mUSDT") {
    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /// @dev Capped so that nobody can push the wrapper past its uint64 supply limit and brick it.
    uint256 public constant MAX_MINT = 1e12;
    uint256 public constant MAX_SUPPLY = 1e18;

    error MintCapExceeded();

    function mint(address to, uint256 amount) external {
        if (amount > MAX_MINT || totalSupply() + amount > MAX_SUPPLY) revert MintCapExceeded();
        _mint(to, amount);
    }
}

/// @notice TESTNET MOCK confidential USDT: OpenZeppelin ERC-7984 wrapper over MockUSDT.
contract ConfidentialUSDTMock is ERC7984ERC20Wrapper {
    constructor(IERC20 underlying_)
        ERC7984("Confidential USDT (Mock)", "cUSDTMock", "")
        ERC7984ERC20Wrapper(underlying_)
    {
        FHE.setCoprocessor(ZamaConfig.getCoprocessorConfig());
    }
}
