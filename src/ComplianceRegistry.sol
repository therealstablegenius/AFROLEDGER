// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @title ComplianceRegistry
/// @notice On-chain KYC/AML status + programmable jurisdictional permissions per asset class.
///         Off-chain screening (services/src/compliance) writes results here; every AFROLEDGER
///         venue contract reads `canTransact` before moving value.
/// @dev Agents inherit the compliance status of their human/DAO owner (Know-Your-Agent -> Know-Your-Owner).
contract ComplianceRegistry is AccessControl {
    bytes32 public constant KYC_OFFICER = keccak256("KYC_OFFICER");
    bytes32 public constant RULE_ADMIN = keccak256("RULE_ADMIN");

    // Asset classes used across the venue
    bytes32 public constant GOODS = keccak256("GOODS_SERVICES");
    bytes32 public constant NFT = keccak256("NFT");
    bytes32 public constant CRYPTO = keccak256("CRYPTO");
    bytes32 public constant COMPUTE = keccak256("COMPUTE");
    bytes32 public constant RWA_SECURITY = keccak256("RWA_SECURITY");
    bytes32 public constant DERIVATIVE = keccak256("DERIVATIVE");
    bytes32 public constant PREDICTION = keccak256("PREDICTION");

    enum Tier { NONE, BASIC, VERIFIED, ACCREDITED, INSTITUTIONAL }

    struct Identity {
        Tier tier;
        bytes2 jurisdiction; // ISO-3166 alpha-2, e.g. "US"
        uint64 expiresAt;
        bool sanctioned;
        address agentOwner; // non-zero => this address is an agent; compliance resolves to owner
    }

    struct AssetRule {
        bool enabled;   // venue-level kill switch for the whole class
        Tier minTier;   // minimum KYC tier to transact
    }

    mapping(address => Identity) public identities;
    mapping(bytes32 => AssetRule) public assetRules;
    mapping(bytes32 => mapping(bytes2 => bool)) public blockedJurisdiction;

    event IdentitySet(address indexed account, Tier tier, bytes2 jurisdiction, uint64 expiresAt);
    event Sanctioned(address indexed account, bool flagged);
    event AgentLinked(address indexed agent, address indexed owner);
    event AssetRuleSet(bytes32 indexed assetClass, bool enabled, Tier minTier);
    event JurisdictionBlocked(bytes32 indexed assetClass, bytes2 jurisdiction, bool blocked);

    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(KYC_OFFICER, admin);
        _grantRole(RULE_ADMIN, admin);

        // Safe defaults: open retail classes, regulated classes OFF until counsel signs off.
        assetRules[GOODS] = AssetRule(true, Tier.BASIC);
        assetRules[NFT] = AssetRule(true, Tier.BASIC);
        assetRules[CRYPTO] = AssetRule(true, Tier.VERIFIED);
        assetRules[COMPUTE] = AssetRule(true, Tier.BASIC);
        assetRules[RWA_SECURITY] = AssetRule(false, Tier.ACCREDITED);
        assetRules[DERIVATIVE] = AssetRule(false, Tier.INSTITUTIONAL);
        assetRules[PREDICTION] = AssetRule(false, Tier.VERIFIED);
    }

    // ---------------------------------------------------------------- writes

    function setIdentity(address account, Tier tier, bytes2 jurisdiction, uint64 expiresAt)
        external
        onlyRole(KYC_OFFICER)
    {
        Identity storage id = identities[account];
        id.tier = tier;
        id.jurisdiction = jurisdiction;
        id.expiresAt = expiresAt;
        emit IdentitySet(account, tier, jurisdiction, expiresAt);
    }

    function setSanctioned(address account, bool flagged) external onlyRole(KYC_OFFICER) {
        identities[account].sanctioned = flagged;
        emit Sanctioned(account, flagged);
    }

    /// @notice Owner links an agent to themselves. The agent then trades under the owner's KYC.
    function linkAgent(address agent) external {
        require(agent != msg.sender, "self");
        Identity storage a = identities[agent];
        require(a.agentOwner == address(0) || a.agentOwner == msg.sender, "agent owned");
        require(a.tier == Tier.NONE, "agent has own KYC");
        a.agentOwner = msg.sender;
        emit AgentLinked(agent, msg.sender);
    }

    function unlinkAgent(address agent) external {
        require(identities[agent].agentOwner == msg.sender, "not owner");
        identities[agent].agentOwner = address(0);
        emit AgentLinked(agent, address(0));
    }

    function setAssetRule(bytes32 assetClass, bool enabled, Tier minTier) external onlyRole(RULE_ADMIN) {
        assetRules[assetClass] = AssetRule(enabled, minTier);
        emit AssetRuleSet(assetClass, enabled, minTier);
    }

    function setJurisdictionBlocked(bytes32 assetClass, bytes2 jurisdiction, bool blocked)
        external
        onlyRole(RULE_ADMIN)
    {
        blockedJurisdiction[assetClass][jurisdiction] = blocked;
        emit JurisdictionBlocked(assetClass, jurisdiction, blocked);
    }

    // ---------------------------------------------------------------- reads

    function resolve(address account) public view returns (address subject) {
        subject = account;
        address owner = identities[account].agentOwner;
        if (owner != address(0)) {
            // an agent is sanctioned if either it or its owner is
            subject = owner;
        }
    }

    function canTransact(address account, bytes32 assetClass) public view returns (bool ok, string memory reason) {
        AssetRule memory rule = assetRules[assetClass];
        if (!rule.enabled) return (false, "asset class disabled");
        if (identities[account].sanctioned) return (false, "sanctioned");
        address subject = resolve(account);
        Identity memory id = identities[subject];
        if (id.sanctioned) return (false, "owner sanctioned");
        if (id.tier < rule.minTier) return (false, "kyc tier too low");
        if (id.expiresAt != 0 && id.expiresAt < block.timestamp) return (false, "kyc expired");
        if (blockedJurisdiction[assetClass][id.jurisdiction]) return (false, "jurisdiction blocked");
        return (true, "");
    }

    function requireCanTransact(address account, bytes32 assetClass) external view {
        (bool ok, string memory reason) = canTransact(account, assetClass);
        require(ok, reason);
    }
}
