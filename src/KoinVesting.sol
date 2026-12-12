// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @notice A fixed prefunded allocation with immutable beneficiary and a linear vesting schedule.
abstract contract KoinVestingSchedule is ReentrancyGuard {
    using SafeERC20 for IERC20;

    IERC20 public immutable token;
    address public immutable beneficiary;
    uint256 public immutable allocation;
    uint64 public immutable start;
    uint64 public immutable cliff;
    uint64 public immutable end;
    uint256 public released;

    error InvalidSchedule();
    error NothingToRelease();
    event Released(address indexed beneficiary, uint256 amount);

    constructor(IERC20 token_, address beneficiary_, uint256 allocation_, uint64 start_, uint64 cliff_, uint64 end_) {
        if (address(token_) == address(0) || beneficiary_ == address(0) || allocation_ == 0
            || start_ > cliff_ || cliff_ > end_ || end_ <= start_ || end_ <= block.timestamp) {
            revert InvalidSchedule();
        }
        token = token_;
        beneficiary = beneficiary_;
        allocation = allocation_;
        start = start_;
        cliff = cliff_;
        end = end_;
    }

    function vestedAt(uint256 timestamp) public view returns (uint256) {
        if (timestamp < cliff) return 0;
        if (timestamp >= end) return allocation;
        return Math.mulDiv(allocation, timestamp - start, end - start);
    }

    function release() external nonReentrant {
        uint256 available = vestedAt(block.timestamp) - released;
        uint256 amount = Math.min(available, token.balanceOf(address(this)));
        if (amount == 0) revert NothingToRelease();
        released += amount;
        token.safeTransfer(beneficiary, amount);
        emit Released(beneficiary, amount);
    }
}

/// @notice A vesting vault for an already deployed token.
contract KoinVesting is KoinVestingSchedule {
    constructor(IERC20 token_, address beneficiary_, uint256 allocation_, uint64 start_, uint64 cliff_, uint64 end_)
        KoinVestingSchedule(token_, beneficiary_, allocation_, start_, cliff_, end_)
    {
        if (address(token_).code.length == 0) revert InvalidSchedule();
    }
}

/// @notice Created by the token during genesis, before its runtime code exists.
contract GenesisDeveloperVesting is KoinVestingSchedule {
    constructor(address beneficiary_, uint256 allocation_, uint64 start_, uint64 cliff_, uint64 end_)
        KoinVestingSchedule(IERC20(msg.sender), beneficiary_, allocation_, start_, cliff_, end_) {}
}
