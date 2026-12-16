// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @notice A treasury owned by one human owner (or a parent DAO/multisig) that autonomous
/// agents spend from through scoped session keys. Hard on-chain guardrails per key:
/// expiry, per-token per-transaction cap, per-token hourly rate limit (continuously refilling,
/// so there is no burst at a window boundary), whitelisted tokens and approved counterparties.
/// A hallucinating or compromised agent can lose at most what its limits allow, and the owner
/// can revoke a key or freeze the vault instantly. AfroLedger has no role in this contract.
/// @dev Session-key semantics follow the ERC-4337 / ERC-7579 pattern; this standalone vault
/// can later be packaged as an ERC-7579 executor/validator module for a smart account.
contract AgentSpendVault is ReentrancyGuard {
    using SafeERC20 for IERC20;

    struct Limit {
        uint128 perTx;
        uint128 perHour;
        uint128 available;
        uint64 updated;
    }

    address public immutable owner;
    bool public frozen;

    mapping(address => uint64) public sessionExpiry; // key => unix expiry, 0 = none
    mapping(address => mapping(address => Limit)) public limits; // key => token => limit
    mapping(address => mapping(address => bool)) public counterparty; // key => recipient => allowed

    event SessionSet(address indexed key, uint64 expiresAt);
    event LimitSet(address indexed key, address indexed token, uint128 perTx, uint128 perHour);
    event CounterpartySet(address indexed key, address indexed to, bool allowed);
    event FrozenSet(bool frozen);
    event AgentSpend(address indexed key, address indexed token, address indexed to, uint256 amount, bytes32 memo);
    event OwnerWithdraw(address indexed token, address indexed to, uint256 amount);

    modifier onlyOwner() {
        require(msg.sender == owner, "owner only");
        _;
    }

    constructor(address owner_) {
        require(owner_ != address(0), "zero owner");
        owner = owner_;
    }

    function setSession(address key, uint64 expiresAt) external onlyOwner {
        require(key != address(0) && key != owner, "bad key");
        sessionExpiry[key] = expiresAt;
        emit SessionSet(key, expiresAt);
    }

    function revokeSession(address key) external onlyOwner {
        sessionExpiry[key] = 0;
        emit SessionSet(key, 0);
    }

    /// @notice perHour = 0 removes the token from this key's whitelist.
    function setLimit(address key, address token, uint128 perTx, uint128 perHour) external onlyOwner {
        require(token != address(0), "zero token");
        require(perTx <= perHour, "perTx above hourly");
        limits[key][token] = Limit(perTx, perHour, perHour, uint64(block.timestamp));
        emit LimitSet(key, token, perTx, perHour);
    }

    function setCounterparty(address key, address to, bool allowed) external onlyOwner {
        counterparty[key][to] = allowed;
        emit CounterpartySet(key, to, allowed);
    }

    function setFrozen(bool value) external onlyOwner {
        frozen = value;
        emit FrozenSet(value);
    }

    function availableNow(address key, address token) public view returns (uint256) {
        Limit memory l = limits[key][token];
        if (l.perHour == 0) return 0;
        uint256 elapsed = block.timestamp > l.updated ? block.timestamp - l.updated : 0;
        uint256 refill = elapsed * uint256(l.perHour) / 3600;
        uint256 avail = uint256(l.available) + refill;
        return avail > l.perHour ? l.perHour : avail;
    }

    /// @notice Called by an agent's session key. Sub-cent amounts are fine: limits are in atomic units.
    function spend(address token, address to, uint256 amount, bytes32 memo) external nonReentrant {
        require(!frozen, "frozen");
        uint64 expiry = sessionExpiry[msg.sender];
        require(expiry != 0 && block.timestamp < expiry, "session inactive");
        require(counterparty[msg.sender][to], "counterparty not approved");
        Limit storage l = limits[msg.sender][token];
        require(l.perHour != 0, "token not whitelisted");
        require(amount > 0 && amount <= l.perTx, "over per-tx limit");
        uint256 avail = availableNow(msg.sender, token);
        require(amount <= avail, "over hourly limit");
        l.available = uint128(avail - amount);
        l.updated = uint64(block.timestamp);
        IERC20(token).safeTransfer(to, amount);
        emit AgentSpend(msg.sender, token, to, amount, memo);
    }

    function withdraw(address token, address to, uint256 amount) external onlyOwner nonReentrant {
        IERC20(token).safeTransfer(to, amount);
        emit OwnerWithdraw(token, to, amount);
    }
}
