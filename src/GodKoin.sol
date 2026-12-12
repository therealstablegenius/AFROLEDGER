// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import {KoinGenesis} from "./KoinGenesis.sol";

/// @notice Independent fixed-supply GDK with a prefunded developer vesting vault.
contract GodKoin is KoinGenesis, ERC20Permit {
    event GenesisManifestCommitted(bytes32 indexed manifestHash);

    constructor(address initialTreasury, bytes32 manifestHash, DeveloperSchedule memory developer)
        ERC20("GOD KOIN", "GDK")
        ERC20Permit("GOD KOIN")
        KoinGenesis(initialTreasury, manifestHash, developer)
    {
        emit GenesisManifestCommitted(manifestHash);
    }
}
