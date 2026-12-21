// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC1155} from "@openzeppelin/contracts/token/ERC1155/IERC1155.sol";
import {IERC2981} from "@openzeppelin/contracts/interfaces/IERC2981.sol";
import {IERC165} from "@openzeppelin/contracts/utils/introspection/IERC165.sol";
import {ERC721Holder} from "@openzeppelin/contracts/token/ERC721/utils/ERC721Holder.sol";
import {ERC1155Holder} from "@openzeppelin/contracts/token/ERC1155/utils/ERC1155Holder.sol";
import {ICompliance} from "./ICompliance.sol";

/// @title AfroMarket
/// @notice AFROLEDGER storefront contract.
///         - Goods & services: buyer funds sit in escrow until delivery is confirmed,
///           auto-released after a timeout, or settled by an arbiter in a dispute.
///         - NFTs / digital assets (ERC-721 + ERC-1155, incl. GPU-hour vouchers and service NFTs):
///           seller escrows the asset at listing; purchase is atomic, with ERC-2981 royalties honored.
///         Every trade is gated by ComplianceRegistry for both sides.
contract AfroMarket is AccessControl, ReentrancyGuard, Pausable, ERC721Holder, ERC1155Holder {
    using SafeERC20 for IERC20;

    bytes32 public constant ARBITER = keccak256("ARBITER");
    bytes32 public constant OPERATOR = keccak256("OPERATOR");

    bytes32 public constant GOODS = keccak256("GOODS_SERVICES");
    bytes32 public constant NFT_CLASS = keccak256("NFT");

    uint16 public constant MAX_FEE_BPS = 1_000;     // 10% hard cap
    uint16 public constant MAX_ROYALTY_BPS = 1_500; // 15% royalty cap

    enum Kind { GOODS_SERVICE, ERC721_ASSET, ERC1155_ASSET }
    enum OrderStatus { NONE, PAID, SHIPPED, DISPUTED, RELEASED, REFUNDED }

    struct Listing {
        address seller;
        Kind kind;
        address paymentToken;
        uint256 unitPrice;
        uint256 quantity;      // remaining units
        address assetContract; // NFT contract (0 for goods)
        uint256 tokenId;
        bytes32 assetClass;    // compliance class (e.g. NFT, COMPUTE)
        string metadataURI;    // ipfs://... product description, images, shipping terms
        bool active;
    }

    struct Order {
        uint256 listingId;
        address buyer;
        uint256 quantity;
        uint256 amount;
        uint64 paidAt;
        uint64 releaseAfter;
        OrderStatus status;
    }

    ICompliance public compliance;
    address public treasury;
    uint16 public feeBps;
    uint64 public autoReleaseDelay = 14 days;

    mapping(address => bool) public paymentTokenAllowed;
    uint256 public nextListingId = 1;
    uint256 public nextOrderId = 1;
    mapping(uint256 => Listing) public listings;
    mapping(uint256 => Order) public orders;

    event PaymentTokenSet(address token, bool allowed);
    event Listed(uint256 indexed listingId, address indexed seller, Kind kind, address paymentToken, uint256 unitPrice, uint256 quantity);
    event ListingUpdated(uint256 indexed listingId, uint256 unitPrice, uint256 quantity, bool active);
    event Purchased(uint256 indexed orderId, uint256 indexed listingId, address indexed buyer, uint256 quantity, uint256 amount);
    event Shipped(uint256 indexed orderId, string trackingRef);
    event Disputed(uint256 indexed orderId, string reason);
    event Released(uint256 indexed orderId, uint256 toSeller, uint256 fee);
    event Refunded(uint256 indexed orderId, uint256 amount);
    event AssetSold(uint256 indexed listingId, address indexed buyer, uint256 quantity, uint256 amount, uint256 royalty, uint256 fee);

    constructor(address admin, ICompliance compliance_, address treasury_, uint16 feeBps_) {
        require(feeBps_ <= MAX_FEE_BPS, "fee");
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ARBITER, admin);
        _grantRole(OPERATOR, admin);
        compliance = compliance_;
        treasury = treasury_;
        feeBps = feeBps_;
    }

    // ---------------------------------------------------------------- admin

    function setPaymentToken(address token, bool allowed) external onlyRole(OPERATOR) {
        paymentTokenAllowed[token] = allowed;
        emit PaymentTokenSet(token, allowed);
    }

    function setFee(uint16 bps, address treasury_) external onlyRole(DEFAULT_ADMIN_ROLE) {
        require(bps <= MAX_FEE_BPS, "fee");
        feeBps = bps;
        treasury = treasury_;
    }

    function setAutoReleaseDelay(uint64 d) external onlyRole(OPERATOR) {
        require(d >= 1 days && d <= 90 days, "delay");
        autoReleaseDelay = d;
    }

    function pause() external onlyRole(OPERATOR) { _pause(); }
    function unpause() external onlyRole(OPERATOR) { _unpause(); }

    // ---------------------------------------------------------------- listing

    function listGoods(address paymentToken, uint256 unitPrice, uint256 quantity, string calldata metadataURI)
        external
        whenNotPaused
        returns (uint256 id)
    {
        require(paymentTokenAllowed[paymentToken], "token");
        require(unitPrice > 0 && quantity > 0, "price/qty");
        compliance.requireCanTransact(msg.sender, GOODS);
        id = nextListingId++;
        listings[id] = Listing(msg.sender, Kind.GOODS_SERVICE, paymentToken, unitPrice, quantity, address(0), 0, GOODS, metadataURI, true);
        emit Listed(id, msg.sender, Kind.GOODS_SERVICE, paymentToken, unitPrice, quantity);
    }

    /// @param assetClass compliance class, e.g. NFT for art/music, COMPUTE for GPU-hour vouchers.
    function listAsset(
        address assetContract,
        uint256 tokenId,
        uint256 quantity,
        address paymentToken,
        uint256 unitPrice,
        bytes32 assetClass,
        string calldata metadataURI
    ) external whenNotPaused nonReentrant returns (uint256 id) {
        require(paymentTokenAllowed[paymentToken], "token");
        require(unitPrice > 0 && quantity > 0, "price/qty");
        compliance.requireCanTransact(msg.sender, assetClass);

        Kind kind;
        if (IERC165(assetContract).supportsInterface(type(IERC721).interfaceId)) {
            require(quantity == 1, "721 qty");
            kind = Kind.ERC721_ASSET;
            IERC721(assetContract).safeTransferFrom(msg.sender, address(this), tokenId);
        } else if (IERC165(assetContract).supportsInterface(type(IERC1155).interfaceId)) {
            kind = Kind.ERC1155_ASSET;
            IERC1155(assetContract).safeTransferFrom(msg.sender, address(this), tokenId, quantity, "");
        } else {
            revert("unsupported asset");
        }

        id = nextListingId++;
        listings[id] = Listing(msg.sender, kind, paymentToken, unitPrice, quantity, assetContract, tokenId, assetClass, metadataURI, true);
        emit Listed(id, msg.sender, kind, paymentToken, unitPrice, quantity);
    }

    function updateListing(uint256 id, uint256 unitPrice) external {
        Listing storage l = listings[id];
        require(l.seller == msg.sender, "not seller");
        require(l.active && unitPrice > 0, "inactive/price");
        l.unitPrice = unitPrice;
        emit ListingUpdated(id, unitPrice, l.quantity, true);
    }

    /// @notice Delist. Escrowed NFTs go back to the seller. Open goods orders are unaffected.
    function cancelListing(uint256 id) external nonReentrant {
        Listing storage l = listings[id];
        require(l.seller == msg.sender || hasRole(OPERATOR, msg.sender), "auth");
        require(l.active, "inactive");
        l.active = false;
        uint256 qty = l.quantity;
        l.quantity = 0;
        if (l.kind == Kind.ERC721_ASSET && qty > 0) {
            IERC721(l.assetContract).safeTransferFrom(address(this), l.seller, l.tokenId);
        } else if (l.kind == Kind.ERC1155_ASSET && qty > 0) {
            IERC1155(l.assetContract).safeTransferFrom(address(this), l.seller, l.tokenId, qty, "");
        }
        emit ListingUpdated(id, l.unitPrice, 0, false);
    }

    // ---------------------------------------------------------------- buying

    /// @param maxTotal slippage guard against a seller re-pricing in the same block.
    function buy(uint256 listingId, uint256 quantity, uint256 maxTotal)
        external
        whenNotPaused
        nonReentrant
        returns (uint256 orderId)
    {
        Listing storage l = listings[listingId];
        require(l.active, "inactive");
        require(quantity > 0 && quantity <= l.quantity, "qty");
        uint256 total = l.unitPrice * quantity;
        require(total <= maxTotal, "price moved");
        compliance.requireCanTransact(msg.sender, l.assetClass);
        compliance.requireCanTransact(l.seller, l.assetClass);

        l.quantity -= quantity;
        if (l.quantity == 0) l.active = false;

        IERC20 token = IERC20(l.paymentToken);

        if (l.kind == Kind.GOODS_SERVICE) {
            token.safeTransferFrom(msg.sender, address(this), total);
            orderId = nextOrderId++;
            orders[orderId] = Order(
                listingId, msg.sender, quantity, total, uint64(block.timestamp),
                uint64(block.timestamp) + autoReleaseDelay, OrderStatus.PAID
            );
            emit Purchased(orderId, listingId, msg.sender, quantity, total);
            return orderId;
        }

        // Atomic digital-asset sale
        uint256 fee = (total * feeBps) / 10_000;
        uint256 royalty;
        address royaltyReceiver;
        if (IERC165(l.assetContract).supportsInterface(type(IERC2981).interfaceId)) {
            (royaltyReceiver, royalty) = IERC2981(l.assetContract).royaltyInfo(l.tokenId, total);
            uint256 cap = (total * MAX_ROYALTY_BPS) / 10_000;
            if (royalty > cap) royalty = cap;
            if (royaltyReceiver == address(0)) royalty = 0;
        }
        uint256 toSeller = total - fee - royalty;

        if (fee > 0) token.safeTransferFrom(msg.sender, treasury, fee);
        if (royalty > 0) token.safeTransferFrom(msg.sender, royaltyReceiver, royalty);
        token.safeTransferFrom(msg.sender, l.seller, toSeller);

        if (l.kind == Kind.ERC721_ASSET) {
            IERC721(l.assetContract).safeTransferFrom(address(this), msg.sender, l.tokenId);
        } else {
            IERC1155(l.assetContract).safeTransferFrom(address(this), msg.sender, l.tokenId, quantity, "");
        }
        emit AssetSold(listingId, msg.sender, quantity, total, royalty, fee);
        return 0;
    }

    // ---------------------------------------------------------------- goods escrow lifecycle

    function markShipped(uint256 orderId, string calldata trackingRef) external {
        Order storage o = orders[orderId];
        require(listings[o.listingId].seller == msg.sender, "not seller");
        require(o.status == OrderStatus.PAID, "status");
        o.status = OrderStatus.SHIPPED;
        // give buyer the full window from shipment
        o.releaseAfter = uint64(block.timestamp) + autoReleaseDelay;
        emit Shipped(orderId, trackingRef);
    }

    /// @notice Buyer confirms delivery -> seller paid immediately.
    function confirmDelivery(uint256 orderId) external nonReentrant {
        Order storage o = orders[orderId];
        require(o.buyer == msg.sender, "not buyer");
        require(o.status == OrderStatus.PAID || o.status == OrderStatus.SHIPPED, "status");
        _release(orderId);
    }

    /// @notice Anyone can release after the timeout if the buyer didn't dispute.
    function claimAfterTimeout(uint256 orderId) external nonReentrant {
        Order storage o = orders[orderId];
        require(o.status == OrderStatus.SHIPPED, "must ship first");
        require(block.timestamp >= o.releaseAfter, "too early");
        _release(orderId);
    }

    function dispute(uint256 orderId, string calldata reason) external {
        Order storage o = orders[orderId];
        require(o.buyer == msg.sender, "not buyer");
        require(o.status == OrderStatus.PAID || o.status == OrderStatus.SHIPPED, "status");
        require(block.timestamp < o.releaseAfter, "window closed");
        o.status = OrderStatus.DISPUTED;
        emit Disputed(orderId, reason);
    }

    /// @notice Seller can refund voluntarily (e.g. out of stock) at any time before release.
    function sellerRefund(uint256 orderId) external nonReentrant {
        Order storage o = orders[orderId];
        require(listings[o.listingId].seller == msg.sender, "not seller");
        require(o.status == OrderStatus.PAID || o.status == OrderStatus.SHIPPED || o.status == OrderStatus.DISPUTED, "status");
        _refund(orderId, o.amount);
    }

    /// @param buyerBps share of the escrow returned to the buyer (0..10000). Remainder released to seller.
    function resolveDispute(uint256 orderId, uint16 buyerBps) external onlyRole(ARBITER) nonReentrant {
        Order storage o = orders[orderId];
        require(o.status == OrderStatus.DISPUTED, "not disputed");
        require(buyerBps <= 10_000, "bps");
        uint256 refundAmt = (o.amount * buyerBps) / 10_000;
        if (refundAmt == o.amount) {
            _refund(orderId, refundAmt);
            return;
        }
        if (refundAmt > 0) {
            IERC20(listings[o.listingId].paymentToken).safeTransfer(o.buyer, refundAmt);
            emit Refunded(orderId, refundAmt);
            o.amount -= refundAmt;
        }
        _release(orderId);
    }

    function _release(uint256 orderId) internal {
        Order storage o = orders[orderId];
        Listing storage l = listings[o.listingId];
        o.status = OrderStatus.RELEASED;
        uint256 fee = (o.amount * feeBps) / 10_000;
        uint256 toSeller = o.amount - fee;
        IERC20 token = IERC20(l.paymentToken);
        if (fee > 0) token.safeTransfer(treasury, fee);
        token.safeTransfer(l.seller, toSeller);
        emit Released(orderId, toSeller, fee);
    }

    function _refund(uint256 orderId, uint256 amount) internal {
        Order storage o = orders[orderId];
        o.status = OrderStatus.REFUNDED;
        IERC20(listings[o.listingId].paymentToken).safeTransfer(o.buyer, amount);
        emit Refunded(orderId, amount);
    }

    function supportsInterface(bytes4 id) public view override(AccessControl, ERC1155Holder) returns (bool) {
        return super.supportsInterface(id);
    }
}
