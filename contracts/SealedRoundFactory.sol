// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {IERC7984ERC20Wrapper} from "@openzeppelin/confidential-contracts/interfaces/IERC7984ERC20Wrapper.sol";
import {SealedRound} from "./SealedRound.sol";

/// @title Creates rounds that all pay with one fixed, known token.
/// @notice Meters and participants must check `isRound` before encrypting for a round: it proves the
/// round runs this code with this token, whoever sponsors it.
contract SealedRoundFactory {
    IERC7984ERC20Wrapper public immutable token;
    mapping(address => bool) public isRound;

    event RoundCreated(address indexed round, address indexed sponsor);

    constructor(IERC7984ERC20Wrapper token_) {
        token = token_;
    }

    function createRound(SealedRound.Terms calldata terms, SealedRound.Enrollment[] calldata members)
        external
        returns (SealedRound round)
    {
        round = new SealedRound(token, msg.sender, terms, members);
        isRound[address(round)] = true;
        emit RoundCreated(address(round), msg.sender);
    }
}
