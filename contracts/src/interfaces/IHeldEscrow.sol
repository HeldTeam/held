// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title IHeldEscrow
/// @notice The frozen interface of HELD's task escrow (see shared/contracts.md).
/// A vault opens a task with the bill plus the helper's fee; the settler proposes a payout,
/// a cool-off runs, and anyone settles it. Payer or helper may object during the cool-off.
interface IHeldEscrow {
    enum State {
        None,
        Funded,
        Reported,
        ReleaseProposed,
        RefundProposed,
        Frozen,
        Settled
    }

    struct Task {
        address payer;
        address helper;
        uint256 amount;
        uint256 fee;
        uint64 deadline;
        uint64 settleableAt;
        State state;
        uint8 objections;
        bytes32 proofHash;
    }

    event TaskOpened(
        bytes32 indexed taskId,
        address indexed payer,
        address indexed helper,
        bytes helperName,
        uint256 amount,
        uint256 fee,
        uint64 deadline
    );
    event DoneReported(bytes32 indexed taskId, bytes32 proofHash);
    event ReleaseProposed(bytes32 indexed taskId, bool checkedIndependently, uint64 settleableAt);
    event RefundProposed(bytes32 indexed taskId, uint64 settleableAt);
    event Objected(bytes32 indexed taskId, address indexed by, uint8 objections);
    event Resolved(bytes32 indexed taskId, bool toHelper);
    event Settled(bytes32 indexed taskId, bool toHelper, uint256 toHelperAmount, uint256 commissionPaid, uint256 refunded);

    function open(bytes32 taskId, address helper, bytes calldata helperName, uint256 amount, uint256 fee, uint64 deadline)
        external;
    function reportDone(bytes32 taskId, bytes32 proofHash) external;
    function proposeRelease(bytes32 taskId, bool checkedIndependently) external;
    function proposeRefund(bytes32 taskId) external;
    function object(bytes32 taskId) external;
    function resolve(bytes32 taskId, bool toHelper) external;
    function settle(bytes32 taskId) external;
    function getTask(bytes32 taskId) external view returns (Task memory);
}
