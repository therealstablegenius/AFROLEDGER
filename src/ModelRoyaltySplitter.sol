// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @notice Tokenized model weights and royalties. Bound to a model weights hash and a reviewed
/// license hash, with fixed shares for the base model author, fine-tuners and dataset
/// contributors. Point an x402 `payTo` (or any payment) at this contract and every paid query
/// streams fractional micro-royalties: each contributor withdraws their accrued share of any
/// ERC-20 at any time (pull payments; no loops over payees during payment).
contract ModelRoyaltySplitter is ReentrancyGuard {
    using SafeERC20 for IERC20;

    bytes32 public immutable weightsHash;
    bytes32 public immutable licenseHash;
    uint256 public immutable totalShares;
    address[] public payees;
    mapping(address => uint256) public shares;
    mapping(address => uint256) public totalReleased;
    mapping(address => mapping(address => uint256)) public released;

    event Released(address indexed token, address indexed payee, uint256 amount);

    constructor(bytes32 weightsHash_, bytes32 licenseHash_, address[] memory payees_, uint256[] memory shares_) {
        require(weightsHash_ != bytes32(0) && licenseHash_ != bytes32(0), "zero hash");
        require(payees_.length == shares_.length && payees_.length > 0 && payees_.length <= 64, "bad payees");
        uint256 total;
        for (uint256 i; i < payees_.length; ++i) {
            require(payees_[i] != address(0) && shares_[i] > 0 && shares[payees_[i]] == 0, "bad payee");
            shares[payees_[i]] = shares_[i];
            payees.push(payees_[i]);
            total += shares_[i];
        }
        weightsHash = weightsHash_;
        licenseHash = licenseHash_;
        totalShares = total;
    }

    function pending(address token, address payee) public view returns (uint256) {
        uint256 received = IERC20(token).balanceOf(address(this)) + totalReleased[token];
        return received * shares[payee] / totalShares - released[token][payee];
    }

    function release(address token, address payee) external nonReentrant {
        uint256 amount = pending(token, payee);
        require(amount > 0, "nothing due");
        released[token][payee] += amount;
        totalReleased[token] += amount;
        IERC20(token).safeTransfer(payee, amount);
        emit Released(token, payee, amount);
    }

    function payeeCount() external view returns (uint256) {
        return payees.length;
    }
}
