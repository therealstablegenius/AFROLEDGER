// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title PaymentStream — pay-as-you-go channels
/// @notice Second-by-second money streams for continuous services (GPU rental, live inference,
///         audio/video). Either side can stop the stream the instant a connection drops; the provider
///         keeps exactly what was earned and the payer gets the rest back.
///         Self-contained so it works on any EVM chain; services/ can also route to Sablier or Superfluid.
contract PaymentStream is ReentrancyGuard {
    using SafeERC20 for IERC20;

    struct Stream {
        address sender;
        address recipient;
        IERC20 token;
        uint128 ratePerSecond;
        uint64 startTime;
        uint64 stopTime;      // 0 while running
        uint256 deposit;
        uint256 withdrawn;
    }

    uint256 public nextStreamId = 1;
    mapping(uint256 => Stream) public streams;

    event StreamCreated(uint256 indexed id, address indexed sender, address indexed recipient, address token, uint128 ratePerSecond, uint256 deposit);
    event ToppedUp(uint256 indexed id, uint256 amount);
    event Withdrawn(uint256 indexed id, uint256 amount);
    event Stopped(uint256 indexed id, uint256 paidToRecipient, uint256 refunded);

    function create(address recipient, IERC20 token, uint128 ratePerSecond, uint256 deposit)
        external
        nonReentrant
        returns (uint256 id)
    {
        require(recipient != address(0) && ratePerSecond > 0 && deposit >= ratePerSecond, "params");
        token.safeTransferFrom(msg.sender, address(this), deposit);
        id = nextStreamId++;
        streams[id] = Stream(msg.sender, recipient, token, ratePerSecond, uint64(block.timestamp), 0, deposit, 0);
        emit StreamCreated(id, msg.sender, recipient, address(token), ratePerSecond, deposit);
    }

    function topUp(uint256 id, uint256 amount) external nonReentrant {
        Stream storage s = streams[id];
        require(s.stopTime == 0, "stopped");
        require(earned(id) < s.deposit, "depleted"); // a depleted stream must be restarted
        s.token.safeTransferFrom(msg.sender, address(this), amount);
        s.deposit += amount;
        emit ToppedUp(id, amount);
    }

    /// @notice Total earned by the recipient so far (capped at deposit).
    function earned(uint256 id) public view returns (uint256) {
        Stream storage s = streams[id];
        uint256 end = s.stopTime == 0 ? block.timestamp : s.stopTime;
        uint256 e = (end - s.startTime) * s.ratePerSecond;
        return e > s.deposit ? s.deposit : e;
    }

    function withdrawable(uint256 id) public view returns (uint256) {
        return earned(id) - streams[id].withdrawn;
    }

    function withdraw(uint256 id) external nonReentrant {
        Stream storage s = streams[id];
        require(msg.sender == s.recipient, "recipient");
        uint256 amt = withdrawable(id);
        require(amt > 0, "nothing");
        s.withdrawn += amt;
        s.token.safeTransfer(s.recipient, amt);
        emit Withdrawn(id, amt);
    }

    function stop(uint256 id) external nonReentrant {
        Stream storage s = streams[id];
        require(msg.sender == s.sender || msg.sender == s.recipient, "party");
        require(s.stopTime == 0, "stopped");
        uint256 e = earned(id);
        s.stopTime = uint64(block.timestamp);
        uint256 toRecipient = e - s.withdrawn;
        uint256 refund = s.deposit - e;
        s.withdrawn = e;
        s.deposit = e;
        if (toRecipient > 0) s.token.safeTransfer(s.recipient, toRecipient);
        if (refund > 0) s.token.safeTransfer(s.sender, refund);
        emit Stopped(id, toRecipient, refund);
    }
}
