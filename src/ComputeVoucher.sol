// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC1155} from "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";

/// @notice Standardized ERC-1155 GPU-hour vouchers. A registered compute provider defines a SKU
/// (hardware class such as H100 or B200, region, delivery window) and issues vouchers to itself.
/// One unit = one GPU-hour of that SKU. Holders redeem by burning units; the provider confirms
/// fulfillment with a job receipt hash. A SKU whose window starts in the future is a forward
/// voucher for prepaid, physically delivered compute. Vouchers are a provider's service promise,
/// not a cash-settled derivative; there is no margin, leverage or cash settlement here.
contract ComputeVoucher is ERC1155 {
    struct Sku {
        address provider;
        bytes32 hardware; // e.g. "H100-80GB", "B200"
        bytes32 region;
        uint64 deliveryStart;
        uint64 deliveryEnd;
        uint256 issued;
        uint256 redeemed;
    }

    address public immutable steward;
    uint256 public skuCount;
    uint256 public redemptionCount;
    mapping(address => bool) public provider;
    mapping(uint256 => Sku) public skus;
    mapping(uint256 => address) public redemptionHolder;
    mapping(uint256 => uint256) public redemptionSku;
    mapping(uint256 => bytes32) public fulfillment;

    event ProviderSet(address indexed provider, bool approved);
    event SkuCreated(uint256 indexed skuId, address indexed provider, bytes32 hardware, bytes32 region, uint64 deliveryStart, uint64 deliveryEnd);
    event Issued(uint256 indexed skuId, uint256 hours_);
    event RedemptionRequested(uint256 indexed redemptionId, uint256 indexed skuId, address indexed holder, uint256 hours_, bytes32 jobSpec);
    event Fulfilled(uint256 indexed redemptionId, bytes32 jobReceipt);

    constructor(address steward_, string memory uri_) ERC1155(uri_) {
        require(steward_ != address(0), "zero steward");
        steward = steward_;
    }

    function setProvider(address who, bool approved) external {
        require(msg.sender == steward, "steward only");
        provider[who] = approved;
        emit ProviderSet(who, approved);
    }

    function createSku(bytes32 hardware, bytes32 region, uint64 deliveryStart, uint64 deliveryEnd)
        external
        returns (uint256 skuId)
    {
        require(provider[msg.sender], "provider only");
        require(deliveryEnd > deliveryStart && deliveryEnd > block.timestamp, "bad window");
        skuId = ++skuCount;
        skus[skuId] = Sku(msg.sender, hardware, region, deliveryStart, deliveryEnd, 0, 0);
        emit SkuCreated(skuId, msg.sender, hardware, region, deliveryStart, deliveryEnd);
    }

    function issue(uint256 skuId, uint256 hours_) external {
        Sku storage s = skus[skuId];
        require(s.provider == msg.sender && provider[msg.sender], "sku provider only");
        s.issued += hours_;
        _mint(msg.sender, skuId, hours_, "");
        emit Issued(skuId, hours_);
    }

    function redeem(uint256 skuId, uint256 hours_, bytes32 jobSpec) external returns (uint256 redemptionId) {
        Sku storage s = skus[skuId];
        require(block.timestamp >= s.deliveryStart && block.timestamp <= s.deliveryEnd, "outside delivery window");
        _burn(msg.sender, skuId, hours_);
        s.redeemed += hours_;
        redemptionId = ++redemptionCount;
        redemptionHolder[redemptionId] = msg.sender;
        redemptionSku[redemptionId] = skuId;
        emit RedemptionRequested(redemptionId, skuId, msg.sender, hours_, jobSpec);
    }

    function confirm(uint256 redemptionId, bytes32 jobReceipt) external {
        require(skus[redemptionSku[redemptionId]].provider == msg.sender, "sku provider only");
        require(fulfillment[redemptionId] == bytes32(0) && jobReceipt != bytes32(0), "already confirmed");
        fulfillment[redemptionId] = jobReceipt;
        emit Fulfilled(redemptionId, jobReceipt);
    }
}
