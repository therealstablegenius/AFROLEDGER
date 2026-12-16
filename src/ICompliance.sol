// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface ICompliance {
    function requireCanTransact(address account, bytes32 assetClass) external view;
    function canTransact(address account, bytes32 assetClass) external view returns (bool ok, string memory reason);
}
