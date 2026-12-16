// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC4626} from "@openzeppelin/contracts/interfaces/IERC4626.sol";
import {IERC1271} from "@openzeppelin/contracts/interfaces/IERC1271.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ERC721Holder} from "@openzeppelin/contracts/token/ERC721/utils/ERC721Holder.sol";
import {ERC1155Holder} from "@openzeppelin/contracts/token/ERC1155/utils/ERC1155Holder.sol";
import {IAccount, PackedUserOperation} from "./IERC4337.sol";

/// @title AgentAccount — programmable wallet for an autonomous agent
/// @notice ERC-4337 (v0.7) smart account owned by a human or parent DAO. The owner issues scoped
///         SESSION KEYS to the agent with hard on-chain guardrails:
///           * validity window (validAfter / validUntil)
///           * whitelisted target contracts and function selectors
///           * per-token spend caps per rolling hour (address(0) = native ETH)
///           * optional counterparty allowlist for ERC-20 transfers/approvals
///         A hallucinating or compromised agent can at most spend its hourly cap, only with approved
///         counterparties, until the owner revokes the key or freezes the account.
///
///         Built-in TREASURY REBALANCING: anyone (a keeper) can call `rebalance()`; idle operating funds
///         above a ceiling are swept into a yield vault (ERC-4626, e.g. a USDC savings vault), and pulled
///         back when below a floor. A "hot wallet" (the agent's x402 EOA) is topped up to a micro-balance.
///
/// @dev Policy is enforced at EXECUTION (inside `executeAsSession`) so validation stays within the
///      ERC-7562 rules (no TIMESTAMP in validation; the time window is returned in validationData).
///      Architecture follows the ERC-7579 idea of separated validator/policy concerns, but this is a single
///      contract, not a certified 7579 modular account.
contract AgentAccount is IAccount, IERC1271, ReentrancyGuard, ERC721Holder, ERC1155Holder {
    using SafeERC20 for IERC20;

    struct Session {
        uint48 validAfter;
        uint48 validUntil;
        bool active;
        bool counterpartyAllowlist;
    }

    struct SpendLimit {
        uint128 perHour;
        uint128 spentInWindow;
        uint64 windowStart;
    }

    struct TreasuryConfig {
        IERC20 token;
        IERC4626 vault;
        uint128 floor;
        uint128 ceiling;
        address hotWallet;
        uint128 hotFloor;
        uint128 hotTarget;
    }

    address public immutable entryPoint;
    address public owner;
    address public guardian;
    bool public frozen;

    mapping(address => Session) public sessions;
    mapping(address => mapping(address => bool)) public allowedTarget;
    mapping(address => mapping(address => mapping(bytes4 => bool))) public allowedSelector;
    mapping(address => mapping(address => SpendLimit)) public spendLimit;
    mapping(address => mapping(address => bool)) public allowedCounterparty;

    TreasuryConfig public treasury;

    event SessionGranted(address indexed key, uint48 validAfter, uint48 validUntil, bool counterpartyAllowlist);
    event SessionRevoked(address indexed key);
    event TargetAllowed(address indexed key, address target, bool allowed);
    event SelectorAllowed(address indexed key, address target, bytes4 selector, bool allowed);
    event SpendLimitSet(address indexed key, address indexed token, uint128 perHour);
    event CounterpartyAllowed(address indexed key, address counterparty, bool allowed);
    event SessionSpend(address indexed key, address indexed token, uint256 amount, uint256 spentInWindow);
    event Frozen(bool frozen);
    event OwnerChanged(address owner);
    event Rebalanced(int256 vaultDelta, uint256 hotTopUp);

    error NotAuthorized();
    error PolicyViolation(string reason);

    modifier onlyOwner() {
        if (msg.sender != owner && msg.sender != address(this)) revert NotAuthorized();
        _;
    }

    modifier onlyOwnerOrEntryPoint() {
        if (msg.sender != owner && msg.sender != entryPoint && msg.sender != address(this)) revert NotAuthorized();
        _;
    }

    constructor(address entryPoint_, address owner_, address guardian_) {
        entryPoint = entryPoint_;
        owner = owner_;
        guardian = guardian_;
    }

    receive() external payable {}

    // ================================================================ ERC-4337

    function validateUserOp(PackedUserOperation calldata op, bytes32 userOpHash, uint256 missingAccountFunds)
        external
        returns (uint256 validationData)
    {
        if (msg.sender != entryPoint) revert NotAuthorized();
        bytes32 h = MessageHashUtils.toEthSignedMessageHash(userOpHash);
        (address signer, ECDSA.RecoverError err, ) = ECDSA.tryRecover(h, op.signature);
        bytes4 sel = op.callData.length >= 4 ? bytes4(op.callData[:4]) : bytes4(0);

        validationData = 1; // SIG_VALIDATION_FAILED
        if (err == ECDSA.RecoverError.NoError) {
            if (sel == this.executeAsSession.selector) {
                (address key, address target, , bytes memory data) =
                    abi.decode(op.callData[4:], (address, address, uint256, bytes));
                Session memory s = sessions[key];
                if (signer == key && s.active && !frozen && _staticPolicyOk(key, target, data)) {
                    // aggregator = 0, validUntil, validAfter packed per ERC-4337
                    validationData = (uint256(s.validUntil) << 160) | (uint256(s.validAfter) << 208);
                }
            } else if (signer == owner) {
                validationData = 0;
            }
        }

        if (missingAccountFunds > 0) {
            (bool ok, ) = payable(msg.sender).call{value: missingAccountFunds}("");
            ok; // EntryPoint verifies the deposit itself
        }
    }

    // ================================================================ execution

    function execute(address target, uint256 value, bytes calldata data)
        external
        onlyOwnerOrEntryPoint
        returns (bytes memory)
    {
        return _call(target, value, data);
    }

    function executeBatch(address[] calldata targets, uint256[] calldata values, bytes[] calldata datas)
        external
        onlyOwnerOrEntryPoint
    {
        require(targets.length == values.length && values.length == datas.length, "len");
        for (uint256 i; i < targets.length; ++i) _call(targets[i], values[i], datas[i]);
    }

    /// @notice Session path via ERC-4337 (signature already checked in validateUserOp).
    function executeAsSession(address key, address target, uint256 value, bytes calldata data)
        external
        nonReentrant
        returns (bytes memory)
    {
        if (msg.sender != entryPoint) revert NotAuthorized();
        _enforce(key, target, value, data);
        return _call(target, value, data);
    }

    /// @notice Session path for agents calling directly from their session-key EOA (no bundler).
    function executeWithSession(address target, uint256 value, bytes calldata data)
        external
        nonReentrant
        returns (bytes memory)
    {
        _enforce(msg.sender, target, value, data);
        return _call(target, value, data);
    }

    function _call(address target, uint256 value, bytes calldata data) internal returns (bytes memory ret) {
        bool ok;
        (ok, ret) = target.call{value: value}(data);
        if (!ok) {
            assembly {
                revert(add(ret, 32), mload(ret))
            }
        }
    }

    // ================================================================ policy

    function _staticPolicyOk(address key, address target, bytes memory data) internal view returns (bool) {
        if (target == address(this)) return false;
        if (!allowedTarget[key][target]) return false;
        if (data.length == 0) return true; // plain value transfer, checked against ETH limit at execution
        if (data.length < 4) return false;
        bytes4 sel = bytes4(data);
        if (sel == IERC20.transfer.selector || sel == IERC20.approve.selector) return true;
        if (sel == IERC20.transferFrom.selector) return false; // never via session
        return allowedSelector[key][target][sel];
    }

    function _enforce(address key, address target, uint256 value, bytes calldata data) internal {
        Session memory s = sessions[key];
        if (frozen) revert PolicyViolation("frozen");
        if (!s.active) revert PolicyViolation("no session");
        if (block.timestamp < s.validAfter || block.timestamp > s.validUntil) revert PolicyViolation("expired");
        if (!_staticPolicyOk(key, target, data)) revert PolicyViolation("target/selector");

        if (value > 0) _spend(key, address(0), value);

        if (data.length >= 4) {
            bytes4 sel = bytes4(data[:4]);
            if (sel == IERC20.transfer.selector || sel == IERC20.approve.selector) {
                if (data.length < 68) revert PolicyViolation("calldata");
                (address counterparty, uint256 amount) = abi.decode(data[4:68], (address, uint256));
                if (s.counterpartyAllowlist && !allowedCounterparty[key][counterparty]) {
                    revert PolicyViolation("counterparty");
                }
                // transfers spend directly; approvals are charged in full because an approval IS spend authority
                _spend(key, target, amount);
            }
        }
    }

    function _spend(address key, address token, uint256 amount) internal {
        SpendLimit storage l = spendLimit[key][token];
        if (l.perHour == 0) revert PolicyViolation("no limit for token");
        if (block.timestamp >= uint256(l.windowStart) + 1 hours) {
            l.windowStart = uint64(block.timestamp);
            l.spentInWindow = 0;
        }
        uint256 next = uint256(l.spentInWindow) + amount;
        if (next > l.perHour) revert PolicyViolation("hourly cap");
        l.spentInWindow = uint128(next);
        emit SessionSpend(key, token, amount, next);
    }

    // ================================================================ owner admin

    function grantSession(address key, uint48 validAfter, uint48 validUntil, bool counterpartyAllowlist)
        external
        onlyOwner
    {
        require(validUntil > validAfter, "window");
        sessions[key] = Session(validAfter, validUntil, true, counterpartyAllowlist);
        emit SessionGranted(key, validAfter, validUntil, counterpartyAllowlist);
    }

    function revokeSession(address key) external {
        if (msg.sender != owner && msg.sender != guardian && msg.sender != address(this)) revert NotAuthorized();
        sessions[key].active = false;
        emit SessionRevoked(key);
    }

    function setAllowedTarget(address key, address target, bool allowed) external onlyOwner {
        allowedTarget[key][target] = allowed;
        emit TargetAllowed(key, target, allowed);
    }

    function setAllowedSelector(address key, address target, bytes4 selector, bool allowed) external onlyOwner {
        allowedSelector[key][target][selector] = allowed;
        emit SelectorAllowed(key, target, selector, allowed);
    }

    function setSpendLimit(address key, address token, uint128 perHour) external onlyOwner {
        spendLimit[key][token].perHour = perHour;
        emit SpendLimitSet(key, token, perHour);
    }

    function setCounterparty(address key, address counterparty, bool allowed) external onlyOwner {
        allowedCounterparty[key][counterparty] = allowed;
        emit CounterpartyAllowed(key, counterparty, allowed);
    }

    /// @notice Kill switch. Guardian (e.g. a DAO multisig or monitoring bot) can freeze; only owner unfreezes.
    function freeze() external {
        if (msg.sender != owner && msg.sender != guardian) revert NotAuthorized();
        frozen = true;
        emit Frozen(true);
    }

    function unfreeze() external onlyOwner {
        frozen = false;
        emit Frozen(false);
    }

    function setOwner(address o) external onlyOwner {
        require(o != address(0), "zero");
        owner = o;
        emit OwnerChanged(o);
    }

    function setGuardian(address g) external onlyOwner {
        guardian = g;
    }

    // ================================================================ treasury module

    function setTreasuryConfig(TreasuryConfig calldata c) external onlyOwner {
        require(c.ceiling >= c.floor, "band");
        require(c.hotTarget >= c.hotFloor, "hot band");
        if (address(c.vault) != address(0)) require(c.vault.asset() == address(c.token), "vault asset");
        treasury = c;
    }

    /// @notice Permissionless keeper hook. Only moves funds between this account, its own vault
    ///         position, and its configured hot wallet.
    function rebalance() external nonReentrant {
        TreasuryConfig memory c = treasury;
        require(address(c.token) != address(0), "no config");
        uint256 hotTopUp;

        if (c.hotWallet != address(0)) {
            uint256 hb = c.token.balanceOf(c.hotWallet);
            if (hb < c.hotFloor) {
                hotTopUp = c.hotTarget - hb;
                uint256 bal0 = c.token.balanceOf(address(this));
                if (hotTopUp > bal0 && address(c.vault) != address(0)) {
                    uint256 need = hotTopUp - bal0;
                    uint256 mw = c.vault.maxWithdraw(address(this));
                    c.vault.withdraw(need > mw ? mw : need, address(this), address(this));
                }
                uint256 bal1 = c.token.balanceOf(address(this));
                if (hotTopUp > bal1) hotTopUp = bal1;
                if (hotTopUp > 0) c.token.safeTransfer(c.hotWallet, hotTopUp);
            }
        }

        int256 delta;
        if (address(c.vault) != address(0)) {
            uint256 bal = c.token.balanceOf(address(this));
            uint256 target = (uint256(c.floor) + uint256(c.ceiling)) / 2;
            if (bal > c.ceiling) {
                uint256 amt = bal - target;
                c.token.forceApprove(address(c.vault), amt);
                c.vault.deposit(amt, address(this));
                delta = int256(amt);
            } else if (bal < c.floor) {
                uint256 need = target - bal;
                uint256 mw = c.vault.maxWithdraw(address(this));
                uint256 amt = need > mw ? mw : need;
                if (amt > 0) {
                    c.vault.withdraw(amt, address(this), address(this));
                    delta = -int256(amt);
                }
            }
        }
        emit Rebalanced(delta, hotTopUp);
    }

    // ================================================================ ERC-1271

    /// @dev Owner signatures only. Session keys can NOT sign 1271 messages: that would let them
    ///      authorize EIP-3009 / Permit transfers that bypass the hourly cap.
    function isValidSignature(bytes32 hash, bytes calldata sig) external view returns (bytes4) {
        (address rec, ECDSA.RecoverError err, ) = ECDSA.tryRecover(hash, sig);
        if (err == ECDSA.RecoverError.NoError && rec == owner) return IERC1271.isValidSignature.selector;
        (rec, err, ) = ECDSA.tryRecover(MessageHashUtils.toEthSignedMessageHash(hash), sig);
        if (err == ECDSA.RecoverError.NoError && rec == owner) return IERC1271.isValidSignature.selector;
        return 0xffffffff;
    }
}
