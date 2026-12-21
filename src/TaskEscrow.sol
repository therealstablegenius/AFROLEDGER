// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";

interface IAgentRegistry {
    function operatorOf(uint256 agentId) external view returns (address);
    function ownerOf(uint256 agentId) external view returns (address);
    function report(uint256 agentId, bool success, bytes32 taskRef) external;
    function slash(uint256 agentId, uint256 amount, address to, bytes32 reason) external returns (uint256);
}

/// @notice Verifiable escrow with optimistic settlement for agent-to-agent work (compute,
/// inference, data, audits). The buyer locks funds for one task. The agent operator delivers a
/// result hash. Payment releases (a) instantly when a trusted attester (TEE quote verifier or
/// zkML prover service) signs the result, (b) when the buyer accepts, or (c) automatically after
/// the dispute window. A dispute goes to the arbiter, who splits funds and can slash the agent's
/// stake to the buyer. Every outcome is written to the agent's KYA record.
contract TaskEscrow is ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum Status { None, Funded, Delivered, Released, Refunded, Disputed, Resolved }

    struct Task {
        address buyer;
        uint256 agentId;
        IERC20 token;
        uint256 amount;
        uint64 deadline;
        uint64 deliveredAt;
        uint32 disputeWindow;
        Status status;
        bytes32 specHash;
        bytes32 resultHash;
    }

    IAgentRegistry public immutable registry;
    address public immutable arbiter;
    uint256 public taskCount;
    mapping(uint256 => Task) public tasks;
    mapping(address => bool) public attester;

    event AttesterSet(address indexed attester, bool trusted);
    event TaskOpened(uint256 indexed taskId, address indexed buyer, uint256 indexed agentId, address token, uint256 amount, bytes32 specHash);
    event TaskDelivered(uint256 indexed taskId, bytes32 resultHash, bool attested);
    event TaskReleased(uint256 indexed taskId, address to, uint256 amount);
    event TaskRefunded(uint256 indexed taskId, uint256 amount);
    event TaskDisputed(uint256 indexed taskId);
    event TaskResolved(uint256 indexed taskId, uint16 agentBps, uint256 slashed);

    constructor(IAgentRegistry registry_, address arbiter_) {
        require(address(registry_) != address(0) && arbiter_ != address(0), "zero address");
        registry = registry_;
        arbiter = arbiter_;
    }

    function setAttester(address who, bool trusted) external {
        require(msg.sender == arbiter, "arbiter only");
        attester[who] = trusted;
        emit AttesterSet(who, trusted);
    }

    function open(uint256 agentId, IERC20 token, uint256 amount, uint64 deadline, uint32 disputeWindow, bytes32 specHash)
        external
        nonReentrant
        returns (uint256 taskId)
    {
        require(registry.ownerOf(agentId) != address(0), "unknown agent");
        require(amount > 0 && deadline > block.timestamp, "bad terms");
        taskId = ++taskCount;
        tasks[taskId] = Task(msg.sender, agentId, token, amount, deadline, 0, disputeWindow, Status.Funded, specHash, 0);
        token.safeTransferFrom(msg.sender, address(this), amount);
        emit TaskOpened(taskId, msg.sender, agentId, address(token), amount, specHash);
    }

    function attestationDigest(uint256 taskId, bytes32 resultHash) public view returns (bytes32) {
        return MessageHashUtils.toEthSignedMessageHash(
            keccak256(abi.encode(block.chainid, address(this), taskId, resultHash))
        );
    }

    /// @param attestation Optional signature from a trusted attester over attestationDigest.
    function deliver(uint256 taskId, bytes32 resultHash, bytes calldata attestation) external nonReentrant {
        Task storage t = tasks[taskId];
        require(t.status == Status.Funded, "not funded");
        require(msg.sender == registry.operatorOf(t.agentId), "operator only");
        require(block.timestamp <= t.deadline, "past deadline");
        require(resultHash != bytes32(0), "zero result");
        t.resultHash = resultHash;
        t.deliveredAt = uint64(block.timestamp);
        bool attested;
        if (attestation.length != 0) {
            (address signer, ECDSA.RecoverError err,) = ECDSA.tryRecover(attestationDigest(taskId, resultHash), attestation);
            attested = err == ECDSA.RecoverError.NoError && attester[signer];
            require(attested, "untrusted attestation");
        }
        emit TaskDelivered(taskId, resultHash, attested);
        if (attested) _release(taskId, t);
        else t.status = Status.Delivered;
    }

    function accept(uint256 taskId) external nonReentrant {
        Task storage t = tasks[taskId];
        require(msg.sender == t.buyer, "buyer only");
        require(t.status == Status.Delivered, "not delivered");
        _release(taskId, t);
    }

    function finalize(uint256 taskId) external nonReentrant {
        Task storage t = tasks[taskId];
        require(t.status == Status.Delivered, "not delivered");
        require(block.timestamp > uint256(t.deliveredAt) + t.disputeWindow, "dispute window open");
        _release(taskId, t);
    }

    function dispute(uint256 taskId) external {
        Task storage t = tasks[taskId];
        require(msg.sender == t.buyer, "buyer only");
        require(t.status == Status.Delivered, "not delivered");
        require(block.timestamp <= uint256(t.deliveredAt) + t.disputeWindow, "window closed");
        t.status = Status.Disputed;
        emit TaskDisputed(taskId);
    }

    /// @notice Buyer reclaims funds when the agent misses the deadline.
    function reclaim(uint256 taskId) external nonReentrant {
        Task storage t = tasks[taskId];
        require(msg.sender == t.buyer, "buyer only");
        require(t.status == Status.Funded && block.timestamp > t.deadline, "not reclaimable");
        t.status = Status.Refunded;
        t.token.safeTransfer(t.buyer, t.amount);
        registry.report(t.agentId, false, bytes32(taskId));
        emit TaskRefunded(taskId, t.amount);
    }

    function resolve(uint256 taskId, uint16 agentBps, uint256 slashAmount) external nonReentrant {
        require(msg.sender == arbiter, "arbiter only");
        require(agentBps <= 10_000, "bps");
        Task storage t = tasks[taskId];
        require(t.status == Status.Disputed, "not disputed");
        t.status = Status.Resolved;
        uint256 toAgent = t.amount * agentBps / 10_000;
        if (toAgent > 0) t.token.safeTransfer(registry.ownerOf(t.agentId), toAgent);
        if (t.amount > toAgent) t.token.safeTransfer(t.buyer, t.amount - toAgent);
        uint256 slashed;
        if (slashAmount > 0) slashed = registry.slash(t.agentId, slashAmount, t.buyer, bytes32(taskId));
        registry.report(t.agentId, agentBps == 10_000, bytes32(taskId));
        emit TaskResolved(taskId, agentBps, slashed);
    }

    function _release(uint256 taskId, Task storage t) private {
        t.status = Status.Released;
        address to = registry.ownerOf(t.agentId);
        t.token.safeTransfer(to, t.amount);
        registry.report(t.agentId, true, bytes32(taskId));
        emit TaskReleased(taskId, to, t.amount);
    }
}
