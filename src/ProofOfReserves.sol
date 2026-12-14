// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @title ProofOfReserves
/// @notice Real-time cryptographic Proof of Reserves for custodial balances.
///         LIABILITIES: each epoch the attestor publishes a Merkle root over every customer balance
///         (leaf = keccak256(bytes.concat(keccak256(abi.encode(account, balance)))) — the OpenZeppelin
///         StandardMerkleTree format), so any customer can verify they're included.
///         RESERVES: custody addresses are registered on-chain and summed live with balanceOf, so solvency
///         (reserves >= liabilities) is checkable by anyone at any block. Off-chain custodian balances
///         (MPC vaults on other chains, qualified-custodian accounts) are reported as attested amounts.
contract ProofOfReserves is AccessControl {
    bytes32 public constant ATTESTOR = keccak256("ATTESTOR");

    struct Epoch {
        bytes32 liabilitiesRoot;
        uint256 totalLiabilities;
        uint256 offchainReserves;  // attested by qualified custodian / auditor
        bytes32 auditReportHash;   // hash of signed auditor/custodian statement
        uint64 timestamp;
    }

    mapping(address => Epoch[]) internal epochs;             // token => history
    mapping(address => address[]) public custodyAddresses;   // token => on-chain reserve wallets

    event EpochPublished(address indexed token, uint256 indexed epoch, bytes32 root, uint256 totalLiabilities, uint256 offchainReserves);
    event CustodyAddressAdded(address indexed token, address wallet);

    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ATTESTOR, admin);
    }

    function addCustodyAddress(address token, address wallet) external onlyRole(DEFAULT_ADMIN_ROLE) {
        custodyAddresses[token].push(wallet);
        emit CustodyAddressAdded(token, wallet);
    }

    function publish(address token, bytes32 root, uint256 totalLiabilities, uint256 offchainReserves, bytes32 auditReportHash)
        external
        onlyRole(ATTESTOR)
    {
        epochs[token].push(Epoch(root, totalLiabilities, offchainReserves, auditReportHash, uint64(block.timestamp)));
        emit EpochPublished(token, epochs[token].length - 1, root, totalLiabilities, offchainReserves);
    }

    function latest(address token) public view returns (Epoch memory e, uint256 index) {
        uint256 n = epochs[token].length;
        require(n > 0, "no epochs");
        return (epochs[token][n - 1], n - 1);
    }

    function onchainReserves(address token) public view returns (uint256 sum) {
        address[] storage w = custodyAddresses[token];
        for (uint256 i; i < w.length; ++i) sum += IERC20(token).balanceOf(w[i]);
    }

    /// @return reserves total, liabilities, collateralization ratio in bps (10000 = 100%)
    function solvency(address token) external view returns (uint256 reserves, uint256 liabilities, uint256 ratioBps) {
        (Epoch memory e, ) = latest(token);
        reserves = onchainReserves(token) + e.offchainReserves;
        liabilities = e.totalLiabilities;
        ratioBps = liabilities == 0 ? type(uint256).max : (reserves * 10_000) / liabilities;
    }

    function verifyInclusion(address token, uint256 epoch, address account, uint256 balance, bytes32[] calldata proof)
        external
        view
        returns (bool)
    {
        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(account, balance))));
        return MerkleProof.verifyCalldata(proof, epochs[token][epoch].liabilitiesRoot, leaf);
    }

    function epochCount(address token) external view returns (uint256) {
        return epochs[token].length;
    }
}
