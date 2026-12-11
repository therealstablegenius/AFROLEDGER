// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {EvidenceRegistry} from "./EvidenceRegistry.sol";

/// @notice Distributes prefunded GDK after an active evidence record and verifier quorum.
/// @dev Use a dedicated deed registry. Verifier independence is a governance requirement.
contract VerifiedGodKoinRewards is EIP712, ReentrancyGuard {
    using SafeERC20 for IERC20;

    bytes32 public constant CLAIM_TYPEHASH = keccak256(
        "Reward(address recipient,uint256 amount,bytes32 decisionId,bytes32 evidenceRoot,uint256 deadline)"
    );
    uint8 public constant MAX_CLAIMS_PER_WINDOW = 32;

    struct ClaimRecord {
        uint64 timestamp;
        uint192 amount;
    }
    struct ClaimWindow {
        uint8 head;
        uint8 count;
        uint256 spent;
        ClaimRecord[MAX_CLAIMS_PER_WINDOW] records;
    }

    IERC20 public immutable token;
    EvidenceRegistry public immutable registry;
    address public immutable admin;
    address public immutable guardian;
    uint8 public immutable quorum;
    uint256 public immutable maxReward;
    uint256 public immutable dailyLimit;
    bool public paused;

    mapping(address => bool) public verifiers;
    mapping(address => bool) public retiredVerifiers;
    mapping(bytes32 => bool) public claimed;
    mapping(address => ClaimWindow) private windows;

    error InvalidConfiguration();
    error Unauthorized();
    error InvalidClaim();
    error InvalidSignatures();
    error RecipientLimit();
    event VerifierChanged(address indexed verifier, bool active);
    event PauseChanged(bool paused);
    event Claimed(bytes32 indexed decisionId, address indexed recipient, uint256 amount);
    event FundsRecovered(uint256 amount);

    constructor(
        IERC20 token_, EvidenceRegistry registry_, address admin_, address guardian_,
        uint8 quorum_, uint256 maxReward_, uint256 dailyLimit_
    ) EIP712("GodKoin Verified Rewards", "2") {
        if (address(token_).code.length == 0 || address(registry_).code.length == 0
            || admin_ == address(0) || guardian_ == address(0) || admin_ == guardian_
            || quorum_ < 2 || quorum_ > 5 || maxReward_ == 0 || maxReward_ > dailyLimit_
            || maxReward_ > type(uint192).max || block.timestamp > type(uint64).max) {
            revert InvalidConfiguration();
        }
        token = token_;
        registry = registry_;
        admin = admin_;
        guardian = guardian_;
        quorum = quorum_;
        maxReward = maxReward_;
        dailyLimit = dailyLimit_;
    }

    function addVerifier(address verifier) external {
        if (msg.sender != admin) revert Unauthorized();
        if (verifier == address(0) || verifiers[verifier] || retiredVerifiers[verifier]) {
            revert InvalidConfiguration();
        }
        verifiers[verifier] = true;
        emit VerifierChanged(verifier, true);
    }

    function retireVerifier(address verifier) external {
        if (msg.sender != admin && msg.sender != guardian) revert Unauthorized();
        if (!verifiers[verifier]) revert InvalidConfiguration();
        verifiers[verifier] = false;
        retiredVerifiers[verifier] = true;
        emit VerifierChanged(verifier, false);
    }

    function setPaused(bool value) external {
        if (msg.sender != admin && !(value && msg.sender == guardian)) revert Unauthorized();
        paused = value;
        emit PauseChanged(value);
    }

    function recoverWhilePaused(uint256 amount) external nonReentrant {
        if (msg.sender != admin) revert Unauthorized();
        if (!paused) revert InvalidConfiguration();
        token.safeTransfer(admin, amount);
        emit FundsRecovered(amount);
    }

    function claim(uint256 amount, bytes32 decisionId, bytes32 root, uint256 deadline,
                   bytes[] calldata signatures) external nonReentrant {
        if (paused || block.timestamp > type(uint64).max || block.timestamp > deadline || amount == 0 || amount > maxReward
            || claimed[decisionId] || !registry.valid(decisionId, root)) revert InvalidClaim();
        if (signatures.length != quorum) revert InvalidSignatures();
        bytes32 message = _hashTypedDataV4(keccak256(abi.encode(
            CLAIM_TYPEHASH, msg.sender, amount, decisionId, root, deadline
        )));
        address previous;
        for (uint256 i = 0; i < signatures.length; i++) {
            address verifier = ECDSA.recover(message, signatures[i]);
            if (uint160(verifier) <= uint160(previous) || !verifiers[verifier] || verifier == msg.sender) {
                revert InvalidSignatures();
            }
            previous = verifier;
        }

        _recordClaim(msg.sender, amount);
        claimed[decisionId] = true;
        token.safeTransfer(msg.sender, amount);
        emit Claimed(decisionId, msg.sender, amount);
    }

    function _recordClaim(address recipient, uint256 amount) private {
        ClaimWindow storage window = windows[recipient];
        uint256 cutoff = block.timestamp >= 1 days ? block.timestamp - 1 days : 0;
        uint8 head = window.head;
        uint8 count = window.count;
        uint256 spent = window.spent;
        while (count != 0) {
            ClaimRecord memory prior = window.records[head];
            if (prior.timestamp > cutoff) break;
            spent -= prior.amount;
            head = (head + 1) % MAX_CLAIMS_PER_WINDOW;
            count--;
        }
        if (count == MAX_CLAIMS_PER_WINDOW || amount > dailyLimit - spent) {
            revert RecipientLimit();
        }
        uint256 tail = (uint256(head) + count) % MAX_CLAIMS_PER_WINDOW;
        window.records[tail] = ClaimRecord(uint64(block.timestamp), uint192(amount));
        if (head != window.head) window.head = head;
        window.count = count + 1;
        window.spent = spent + amount;
    }
}
