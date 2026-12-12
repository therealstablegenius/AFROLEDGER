// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {EvidenceRegistry} from "./EvidenceRegistry.sol";

/// Pooled evidence ingress. Program, organization and review details stay off chain.
/// Enroll this contract as the sole attestor of its dedicated registry.
contract ProgramEvidenceOracle {
    EvidenceRegistry public immutable registry;
    address public immutable governor;
    mapping(address => bool) public operators;
    mapping(bytes32 => bool) public submitted;
    event OperatorSet(address indexed operator, bool active);
    error InvalidSubmission();
    error Unauthorized();

    constructor(EvidenceRegistry registry_) {
        registry = registry_;
        governor = registry_.governor();
    }

    function setOperator(address operator, bool active) external {
        if (msg.sender != governor || operator == address(0)) revert Unauthorized();
        operators[operator] = active;
        emit OperatorSet(operator, active);
    }

    /// caseKey is a persistent, randomly allocated private case identifier common
    /// to retries and both programs. One approved case can produce one decision.
    function submit(bytes32 caseKey, bytes32 root) external returns (bytes32 decisionId) {
        if (!operators[msg.sender]) revert Unauthorized();
        if (caseKey == bytes32(0) || root == bytes32(0) || submitted[caseKey]) revert InvalidSubmission();
        submitted[caseKey] = true;
        return registry.commit(root);
    }
}
