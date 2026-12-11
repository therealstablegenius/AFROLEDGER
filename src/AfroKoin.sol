// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";

/// @notice Independent, fixed-supply AFK. No owner, price promise, or mint authority.
/// @dev Supply is fixed at 100,000 AFK by the contract itself (v1.3), matching GDK.
/// Governance must approve this candidate before deployment; this contract cannot change it, and no
/// deployment parameter can mint a different amount. A different supply means a
/// different token.
contract AfroKoin is ERC20, ERC20Permit {
    uint256 public constant MAX_SUPPLY = 100_000 * 10 ** 18; // 100,000 AFK
    bytes32 public immutable genesisManifestHash;
    constructor(address initialTreasury, bytes32 manifestHash)
        ERC20("AFROKOIN", "AFK") ERC20Permit("AFROKOIN") {
        require(initialTreasury != address(0), "zero treasury");
        require(manifestHash != bytes32(0), "zero manifest");
        genesisManifestHash = manifestHash;
        _mint(initialTreasury, MAX_SUPPLY);
    }
}
