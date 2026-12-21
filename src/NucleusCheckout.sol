// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Permit.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @notice The Nucleus checkout. Non-custodial: every payment moves directly from the
/// payer's wallet to the merchant's payout wallet in one call. This contract never holds
/// member or merchant balances. The steward seals merchants and accepted tokens; a separate
/// guardian can only pause. Each receipt can carry an optional member-controlled deed memory.
contract NucleusCheckout {
    using SafeERC20 for IERC20;

    struct Merchant {
        address payout;
        bool hasSeal;
        uint128 maxPerPayment; // 0 means no per-payment cap
    }

    address public immutable steward;
    address public immutable guardian;
    bool public paused;

    mapping(bytes32 => Merchant) public merchants;
    mapping(address => bool) public acceptedToken;
    mapping(bytes32 => bool) public settled; // keccak256(payer, merchantId, ref)

    event MerchantSet(bytes32 indexed merchantId, address payout, bool hasSeal, uint128 maxPerPayment);
    event TokenSet(address indexed token, bool accepted);
    event PausedSet(bool paused);
    event Receipt(
        bytes32 indexed merchantId,
        address indexed payer,
        address indexed token,
        address payout,
        uint256 amount,
        bytes32 ref,
        bytes32 deedMemory,
        uint8 purpose
    );
    event Refund(bytes32 indexed merchantId, address indexed payer, address indexed token, uint256 amount, bytes32 ref);

    modifier onlySteward() {
        require(msg.sender == steward, "steward only");
        _;
    }

    constructor(address steward_, address guardian_) {
        require(steward_ != address(0) && guardian_ != address(0), "zero role");
        require(steward_ != guardian_, "roles must differ");
        steward = steward_;
        guardian = guardian_;
    }

    function setMerchant(bytes32 merchantId, address payout, bool hasSeal_, uint128 maxPerPayment) external onlySteward {
        require(merchantId != bytes32(0), "zero merchant");
        require(payout != address(0), "zero payout");
        merchants[merchantId] = Merchant(payout, hasSeal_, maxPerPayment);
        emit MerchantSet(merchantId, payout, hasSeal_, maxPerPayment);
    }

    function setToken(address token, bool accepted) external onlySteward {
        require(token != address(0), "zero token");
        acceptedToken[token] = accepted;
        emit TokenSet(token, accepted);
    }

    /// @notice The guardian can pause; only the steward can resume.
    function setPaused(bool value) external {
        require(msg.sender == steward || (value && msg.sender == guardian), "not allowed");
        paused = value;
        emit PausedSet(value);
    }

    /// @notice Pay a sealed merchant. The payer must first approve this contract for `amount`.
    /// A payer/merchant/ref triple is payable once, so a retried checkout cannot double charge.
    function pay(bytes32 merchantId, address token, uint256 amount, bytes32 ref, bytes32 deedMemory, uint8 purpose)
        public
    {
        require(!paused, "paused");
        Merchant memory m = merchants[merchantId];
        require(m.hasSeal, "merchant not sealed");
        require(acceptedToken[token], "token not accepted");
        require(amount > 0, "zero amount");
        require(m.maxPerPayment == 0 || amount <= m.maxPerPayment, "over merchant limit");
        bytes32 key = keccak256(abi.encode(msg.sender, merchantId, ref));
        require(!settled[key], "already paid");
        settled[key] = true;
        IERC20(token).safeTransferFrom(msg.sender, m.payout, amount);
        emit Receipt(merchantId, msg.sender, token, m.payout, amount, ref, deedMemory, purpose);
    }

    /// @notice One-signature checkout for EIP-2612 tokens such as AFK and GDK. A front-run
    /// permit is tolerated so long as the allowance already covers the payment.
    function payWithPermit(
        bytes32 merchantId,
        address token,
        uint256 amount,
        bytes32 ref,
        bytes32 deedMemory,
        uint8 purpose,
        uint256 deadline,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external {
        try IERC20Permit(token).permit(msg.sender, address(this), amount, deadline, v, r, s) {} catch {}
        pay(merchantId, token, amount, ref, deedMemory, purpose);
    }

    /// @notice Merchant-initiated refund straight back to the payer, recorded against the receipt ref.
    /// The merchant's payout wallet must approve this contract for the refund amount.
    function refund(bytes32 merchantId, address payer, address token, uint256 amount, bytes32 ref) external {
        Merchant memory m = merchants[merchantId];
        require(msg.sender == m.payout, "merchant payout only");
        require(settled[keccak256(abi.encode(payer, merchantId, ref))], "unknown receipt");
        IERC20(token).safeTransferFrom(m.payout, payer, amount);
        emit Refund(merchantId, payer, token, amount, ref);
    }
}
