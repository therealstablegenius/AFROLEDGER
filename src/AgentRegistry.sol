// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @notice Know Your Agent (KYA). Each agent gets an on-chain identity tied to its code hash,
/// a metadata URI (agent card / W3C DID document), operator key, staked collateral, uptime
/// heartbeats and a fulfillment record written only by authorized reporters such as TaskEscrow.
/// Stake can be slashed to the harmed party after an arbitrated failure. Inspired by ERC-8004
/// (identity, reputation and validation registries) without claiming conformance to a draft.
contract AgentRegistry is ReentrancyGuard {
    using SafeERC20 for IERC20;

    struct Agent {
        address owner;
        address operator;
        bytes32 codeHash;
        uint64 registeredAt;
        uint64 lastSeen;
        uint32 codeVersion;
        uint32 completed;
        uint32 failed;
        uint256 stake;
        uint256 unbonding;
        uint64 unbondingAt;
        string uri;
    }

    IERC20 public immutable stakeToken;
    address public immutable arbiter;
    uint64 public immutable unbondingDelay;
    uint256 public agentCount;

    mapping(uint256 => Agent) private agents;
    mapping(address => bool) public reporter;

    event AgentRegistered(uint256 indexed agentId, address indexed owner, address operator, bytes32 codeHash, string uri);
    event AgentCodeUpdated(uint256 indexed agentId, bytes32 codeHash, uint32 codeVersion, string uri);
    event OperatorSet(uint256 indexed agentId, address operator);
    event Staked(uint256 indexed agentId, uint256 amount);
    event UnstakeRequested(uint256 indexed agentId, uint256 amount, uint64 availableAt);
    event Unstaked(uint256 indexed agentId, uint256 amount);
    event Heartbeat(uint256 indexed agentId, uint64 at);
    event Outcome(uint256 indexed agentId, bool success, bytes32 indexed taskRef);
    event Slashed(uint256 indexed agentId, uint256 amount, address indexed to, bytes32 reason);
    event ReporterSet(address indexed reporter, bool allowed);

    constructor(IERC20 stakeToken_, address arbiter_, uint64 unbondingDelay_) {
        require(address(stakeToken_) != address(0) && arbiter_ != address(0), "zero address");
        stakeToken = stakeToken_;
        arbiter = arbiter_;
        unbondingDelay = unbondingDelay_;
    }

    modifier onlyOwnerOf(uint256 agentId) {
        require(agents[agentId].owner == msg.sender, "agent owner only");
        _;
    }

    function setReporter(address who, bool allowed) external {
        require(msg.sender == arbiter, "arbiter only");
        reporter[who] = allowed;
        emit ReporterSet(who, allowed);
    }

    function register(address operator, bytes32 codeHash, string calldata uri, uint256 stake)
        external
        nonReentrant
        returns (uint256 agentId)
    {
        require(operator != address(0) && codeHash != bytes32(0), "bad agent");
        agentId = ++agentCount;
        Agent storage a = agents[agentId];
        a.owner = msg.sender;
        a.operator = operator;
        a.codeHash = codeHash;
        a.registeredAt = uint64(block.timestamp);
        a.lastSeen = uint64(block.timestamp);
        a.codeVersion = 1;
        a.uri = uri;
        emit AgentRegistered(agentId, msg.sender, operator, codeHash, uri);
        if (stake > 0) _stake(agentId, stake);
    }

    function updateCode(uint256 agentId, bytes32 codeHash, string calldata uri) external onlyOwnerOf(agentId) {
        require(codeHash != bytes32(0), "zero code");
        Agent storage a = agents[agentId];
        a.codeHash = codeHash;
        a.uri = uri;
        a.codeVersion += 1;
        emit AgentCodeUpdated(agentId, codeHash, a.codeVersion, uri);
    }

    function setOperator(uint256 agentId, address operator) external onlyOwnerOf(agentId) {
        require(operator != address(0), "zero operator");
        agents[agentId].operator = operator;
        emit OperatorSet(agentId, operator);
    }

    function addStake(uint256 agentId, uint256 amount) external nonReentrant {
        require(agents[agentId].owner != address(0), "unknown agent");
        _stake(agentId, amount);
    }

    function _stake(uint256 agentId, uint256 amount) private {
        stakeToken.safeTransferFrom(msg.sender, address(this), amount);
        agents[agentId].stake += amount;
        emit Staked(agentId, amount);
    }

    /// @notice Unbonding stake stays slashable until withdrawn.
    function requestUnstake(uint256 agentId, uint256 amount) external onlyOwnerOf(agentId) {
        Agent storage a = agents[agentId];
        require(amount <= a.stake, "over stake");
        a.stake -= amount;
        a.unbonding += amount;
        a.unbondingAt = uint64(block.timestamp) + unbondingDelay;
        emit UnstakeRequested(agentId, amount, a.unbondingAt);
    }

    function withdrawStake(uint256 agentId) external onlyOwnerOf(agentId) nonReentrant {
        Agent storage a = agents[agentId];
        require(a.unbonding > 0 && block.timestamp >= a.unbondingAt, "still unbonding");
        uint256 amount = a.unbonding;
        a.unbonding = 0;
        stakeToken.safeTransfer(a.owner, amount);
        emit Unstaked(agentId, amount);
    }

    function heartbeat(uint256 agentId) external {
        require(agents[agentId].operator == msg.sender, "operator only");
        agents[agentId].lastSeen = uint64(block.timestamp);
        emit Heartbeat(agentId, uint64(block.timestamp));
    }

    function report(uint256 agentId, bool success, bytes32 taskRef) external {
        require(reporter[msg.sender], "reporter only");
        Agent storage a = agents[agentId];
        require(a.owner != address(0), "unknown agent");
        if (success) a.completed += 1;
        else a.failed += 1;
        emit Outcome(agentId, success, taskRef);
    }

    /// @notice Arbiter or an authorized reporter slashes active stake first, then unbonding stake.
    function slash(uint256 agentId, uint256 amount, address to, bytes32 reason) external nonReentrant returns (uint256 taken) {
        require(msg.sender == arbiter || reporter[msg.sender], "not allowed");
        require(to != address(0), "zero recipient");
        Agent storage a = agents[agentId];
        uint256 fromStake = amount <= a.stake ? amount : a.stake;
        a.stake -= fromStake;
        uint256 rest = amount - fromStake;
        uint256 fromUnbonding = rest <= a.unbonding ? rest : a.unbonding;
        a.unbonding -= fromUnbonding;
        taken = fromStake + fromUnbonding;
        if (taken > 0) stakeToken.safeTransfer(to, taken);
        emit Slashed(agentId, taken, to, reason);
    }

    function getAgent(uint256 agentId) external view returns (Agent memory) {
        return agents[agentId];
    }

    function operatorOf(uint256 agentId) external view returns (address) {
        return agents[agentId].operator;
    }

    function ownerOf(uint256 agentId) external view returns (address) {
        return agents[agentId].owner;
    }
}
