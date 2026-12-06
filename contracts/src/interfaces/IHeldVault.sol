// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title IHeldVault
/// @notice The frozen interface of a user's HELD vault (see shared/contracts.md): types, events,
/// errors and the external functions every rail's vault exposes.
interface IHeldVault {
    struct TaskRequest {
        bytes32 taskId;
        bytes helperName; // the helper's ENS name, DNS-encoded
        address helper; // the helper's payout address on this chain
        uint256 amount; // the bill, USDC (6 decimals)
        uint256 fee; // the helper's fee, USDC
        uint64 deadline;
        uint256 maxIn; // ceiling for the shortfall swap: WETH wei on Sepolia, tinybar on Hedera
    }

    struct Caps {
        uint256 perTask;
        uint256 perDay;
        uint256 perWeek;
    }

    event TaskFunded(
        bytes32 indexed taskId,
        address indexed helper,
        uint256 amount,
        uint256 fee,
        uint8 tier,
        uint256 shortfall,
        uint256 spentIn
    );
    event ApprovalKeySet(bytes32 qx, bytes32 qy);
    event PausedSet(bool paused);

    error NotController();
    error NotOwner();
    error IsPaused();
    error BadApproval();
    error FeeTooHigh();
    error OverCap(uint8 which); // 1 per task, 2 per day, 3 per week
    error HelperMismatch();
    error PriceAboveLimit();

    function fundTask(TaskRequest calldata t, bytes calldata phoneApproval) external;
    function setApprovalKey(bytes32 qx, bytes32 qy) external;
    function setPaused(bool paused) external;
    function approvalDigest(TaskRequest calldata t) external view returns (bytes32);
    function approvalNonce() external view returns (uint256);
    function approvalKey() external view returns (bytes32 qx, bytes32 qy);
    function caps() external view returns (Caps memory phone, Caps memory server, uint256 maxFee);
    function spent() external view returns (uint256 day, uint256 week, uint256 serverDay, uint256 serverWeek);
    function owner() external view returns (address);
    function controller() external view returns (address);
    function escrow() external view returns (address);
    function usdc() external view returns (address);
}
