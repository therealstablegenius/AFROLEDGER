// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import {KoinGenesis} from "./KoinGenesis.sol";

/// @notice Independent fixed-supply AFK with a prefunded developer vesting vault.
contract AfroKoin is KoinGenesis, ERC20Permit {
    constructor(address initialTreasury, bytes32 manifestHash, DeveloperSchedule memory developer)
        ERC20("AFROKOIN", "AFK")
        ERC20Permit("AFROKOIN")
        KoinGenesis(initialTreasury, manifestHash, developer)
    {}
}
