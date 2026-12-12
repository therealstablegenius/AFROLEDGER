// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {GenesisDeveloperVesting} from "./KoinVesting.sol";

/// @notice Shared fixed genesis allocation for AFK and GDK.
abstract contract KoinGenesis is ERC20 {
    uint256 public constant MAX_SUPPLY = 100_000 * 10 ** 18;
    uint256 public constant DEVELOPER_ALLOCATION = 1_300 * 10 ** 18;
    bytes32 public immutable genesisManifestHash;
    GenesisDeveloperVesting public immutable developerVault;

    struct DeveloperSchedule {
        address beneficiary;
        uint64 start;
        uint64 cliff;
        uint64 end;
    }

    constructor(address treasury, bytes32 manifestHash, DeveloperSchedule memory developer) {
        require(treasury != address(0), "zero treasury");
        require(manifestHash != bytes32(0), "zero manifest");
        require(developer.beneficiary != treasury, "developer is treasury");
        require(developer.start < developer.cliff, "developer cliff required");
        genesisManifestHash = manifestHash;
        developerVault = new GenesisDeveloperVesting(
            developer.beneficiary, DEVELOPER_ALLOCATION, developer.start, developer.cliff, developer.end
        );
        _mint(treasury, MAX_SUPPLY - DEVELOPER_ALLOCATION);
        _mint(address(developerVault), DEVELOPER_ALLOCATION);
    }
}
