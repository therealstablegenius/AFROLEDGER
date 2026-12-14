// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {IERC1271} from "@openzeppelin/contracts/interfaces/IERC1271.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title IntentSettlement — outcome-based orders for agents
/// @notice An agent signs an INTENT ("get me >= minAmountOut of tokenOut, I pay <= maxAmountIn of tokenIn,
///         before deadline"), optionally bundled with a service deliverable (serviceHash, e.g. 50k tokens of
///         Llama-3-70B inference + 10 MB of live market data). Solvers compete off-chain
///         (services/src/intents) and the winner settles atomically here: the solver delivers tokenOut,
///         receives tokenIn. If the solver can't deliver the full outcome, nothing happens.
///         Works with EOAs and ERC-1271 smart accounts.
contract IntentSettlement is EIP712, ReentrancyGuard {
    using SafeERC20 for IERC20;

    struct Intent {
        address agent;
        address tokenIn;
        uint256 maxAmountIn;
        address tokenOut;
        uint256 minAmountOut;
        bytes32 serviceHash;  // 0 if pure swap; otherwise commitment to the bundled service
        address solver;       // 0 = any solver; else exclusive (RFQ-style)
        uint256 nonce;
        uint256 deadline;
    }

    bytes32 public constant INTENT_TYPEHASH = keccak256(
        "Intent(address agent,address tokenIn,uint256 maxAmountIn,address tokenOut,uint256 minAmountOut,bytes32 serviceHash,address solver,uint256 nonce,uint256 deadline)"
    );

    mapping(address => mapping(uint256 => bool)) public nonceUsed;

    event IntentFilled(bytes32 indexed intentHash, address indexed agent, address indexed solver, uint256 amountIn, uint256 amountOut, bytes32 serviceHash, bytes32 serviceReceipt);
    event IntentCancelled(address indexed agent, uint256 nonce);

    constructor() EIP712("AFROLEDGER Intents", "1") {}

    function hashIntent(Intent calldata i) public view returns (bytes32) {
        return _hashTypedDataV4(keccak256(abi.encode(
            INTENT_TYPEHASH, i.agent, i.tokenIn, i.maxAmountIn, i.tokenOut, i.minAmountOut,
            i.serviceHash, i.solver, i.nonce, i.deadline
        )));
    }

    function cancel(uint256 nonce) external {
        nonceUsed[msg.sender][nonce] = true;
        emit IntentCancelled(msg.sender, nonce);
    }

    /// @param serviceReceipt solver's commitment to the delivered service (e.g. escrow job id / result hash)
    function fill(Intent calldata i, bytes calldata signature, uint256 amountIn, uint256 amountOut, bytes32 serviceReceipt)
        external
        nonReentrant
    {
        require(block.timestamp <= i.deadline, "expired");
        require(i.solver == address(0) || i.solver == msg.sender, "exclusive");
        require(!nonceUsed[i.agent][i.nonce], "nonce");
        require(amountIn <= i.maxAmountIn, "too expensive");
        require(amountOut >= i.minAmountOut, "insufficient out");
        require(i.serviceHash == bytes32(0) || serviceReceipt != bytes32(0), "service receipt");
        bytes32 h = hashIntent(i);
        require(_validSig(i.agent, h, signature), "sig");
        nonceUsed[i.agent][i.nonce] = true;

        if (amountOut > 0) IERC20(i.tokenOut).safeTransferFrom(msg.sender, i.agent, amountOut);
        IERC20(i.tokenIn).safeTransferFrom(i.agent, msg.sender, amountIn);

        emit IntentFilled(h, i.agent, msg.sender, amountIn, amountOut, i.serviceHash, serviceReceipt);
    }

    /// @dev EOA (ECDSA) or ERC-1271 smart-account signature. Same rules as OpenZeppelin SignatureChecker,
    /// written out so the contract builds for the Shanghai EVM target used by the rest of this repo.
    function _validSig(address signer, bytes32 h, bytes calldata signature) internal view returns (bool) {
        if (signer.code.length == 0) {
            (address rec, ECDSA.RecoverError err, ) = ECDSA.tryRecover(h, signature);
            return err == ECDSA.RecoverError.NoError && rec == signer;
        }
        (bool ok, bytes memory ret) = signer.staticcall(abi.encodeCall(IERC1271.isValidSignature, (h, signature)));
        return ok && ret.length >= 32 && abi.decode(ret, (bytes32)) == bytes32(IERC1271.isValidSignature.selector);
    }
}
