// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";

/// @notice Fixed-supply utility token. No owner, price oracle, redemption or mint authority.
contract GodKoin is ERC20, ERC20Permit {
    uint256 public constant MAX_SUPPLY = 100_000 * 10 ** 18;
    bytes32 public immutable genesisManifestHash;
    event GenesisManifestCommitted(bytes32 indexed manifestHash);

    constructor(address initialTreasury, bytes32 manifestHash)
        ERC20("GOD KOIN", "GDK") ERC20Permit("GOD KOIN")
    {
        require(initialTreasury != address(0), "treasury required");
        require(manifestHash != bytes32(0), "manifest required");
        genesisManifestHash = manifestHash;
        _mint(initialTreasury, MAX_SUPPLY);
        emit GenesisManifestCommitted(manifestHash);
    }
}
