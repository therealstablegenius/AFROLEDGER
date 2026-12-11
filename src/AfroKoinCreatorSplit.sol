// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {AfroKoin} from "./AfroKoin.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @notice Splits opt-in AFK payments for one creator project under a published agreement.
/// @dev Use opaque payment references. Never publish invoices or personal information.
contract AfroKoinCreatorSplit is ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant BPS = 10_000;
    uint256 public constant MAX_PAYEES = 16;

    IERC20 public immutable token;
    bytes32 public immutable agreementHash;
    address[] public payees;
    mapping(address => uint16) public shares;
    mapping(address => uint256) public available;
    mapping(address => mapping(bytes32 => bool)) public paid;

    error InvalidAgreement();
    error InvalidPayment();
    error NothingToWithdraw();
    event Payment(address indexed payer, bytes32 indexed referenceHash, uint256 amount);
    event Withdrawal(address indexed payee, uint256 amount);

    constructor(AfroKoin token_, bytes32 agreementHash_, address[] memory payees_, uint16[] memory shares_) {
        uint256 count = payees_.length;
        if (address(token_).code.length == 0 || agreementHash_ == bytes32(0) || count == 0
            || count > MAX_PAYEES || count != shares_.length) revert InvalidAgreement();
        token = IERC20(address(token_));
        agreementHash = agreementHash_;
        uint256 total;
        for (uint256 i; i < count; ++i) {
            address payee = payees_[i];
            uint16 share = shares_[i];
            if (payee == address(0) || payee == address(this) || share == 0 || shares[payee] != 0) {
                revert InvalidAgreement();
            }
            payees.push(payee);
            shares[payee] = share;
            total += share;
        }
        if (total != BPS) revert InvalidAgreement();
    }

    function pay(bytes32 referenceHash, uint256 amount) external nonReentrant {
        if (referenceHash == bytes32(0) || amount == 0 || paid[msg.sender][referenceHash]) {
            revert InvalidPayment();
        }
        paid[msg.sender][referenceHash] = true;
        uint256 balance = token.balanceOf(address(this));
        token.safeTransferFrom(msg.sender, address(this), amount);
        if (token.balanceOf(address(this)) - balance != amount) revert InvalidPayment();

        uint256 allocated;
        for (uint256 i = 1; i < payees.length; ++i) {
            address payee = payees[i];
            uint256 portion = Math.mulDiv(amount, shares[payee], BPS);
            available[payee] += portion;
            allocated += portion;
        }
        // The agreement identifies its first payee as the recipient of rounding remainders.
        available[payees[0]] += amount - allocated;
        emit Payment(msg.sender, referenceHash, amount);
    }

    function withdraw() external nonReentrant {
        uint256 amount = available[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        available[msg.sender] = 0;
        token.safeTransfer(msg.sender, amount);
        emit Withdrawal(msg.sender, amount);
    }
}
