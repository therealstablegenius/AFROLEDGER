// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {EvidenceRegistry} from "./EvidenceRegistry.sol";

/// @notice Evidence registry and optional, independently registered project components.
/// @dev Component entries are append-only. Read the event history to discover new versions.
contract AfroLedger {
    address public immutable governor;
    EvidenceRegistry public immutable evidenceRegistry;

    mapping(bytes32 componentId => mapping(uint64 version => Component)) public components;
    mapping(bytes32 componentId => uint64 version) public latestVersion;

    struct Component {
        address deployment;
        bytes32 manifestHash;
    }

    error Unauthorized();
    error InvalidGovernor();
    error InvalidComponent();
    error UnexpectedVersion(uint64 expected, uint64 supplied);

    event ComponentRegistered(
        bytes32 indexed componentId,
        uint64 indexed version,
        address indexed deployment,
        bytes32 manifestHash
    );

    constructor(address governor_) {
        if (governor_ == address(0)) revert InvalidGovernor();
        governor = governor_;
        evidenceRegistry = new EvidenceRegistry(governor_);
    }

    /// @notice Register a new version after a human governor reviews its manifest.
    /// @dev This records a reference to deployed code. Integrations must verify the
    /// manifest and apply their own acceptance policy before trusting that code.
    function registerComponent(
        bytes32 componentId,
        uint64 version,
        address deployment,
        bytes32 manifestHash
    ) external {
        if (msg.sender != governor) revert Unauthorized();
        if (componentId == bytes32(0) || deployment.code.length == 0 || manifestHash == bytes32(0)) {
            revert InvalidComponent();
        }

        uint64 expected = latestVersion[componentId] + 1;
        if (version != expected) revert UnexpectedVersion(expected, version);

        components[componentId][version] = Component(deployment, manifestHash);
        latestVersion[componentId] = version;
        emit ComponentRegistered(componentId, version, deployment, manifestHash);
    }
}
