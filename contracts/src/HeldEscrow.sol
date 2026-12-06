// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IHeldEscrow} from "./interfaces/IHeldEscrow.sol";

/// @title HeldEscrow
/// @notice Holds the money for each HELD task until it ends in one of two exits: release to the helper
/// (less a flat commission) or refund to the payer. HELD's settler proposes an exit, a cool-off runs during
/// which the payer or the helper may object, and anyone may then settle. No owner, no upgrade, no pause.
contract HeldEscrow is IHeldEscrow {
    using SafeERC20 for IERC20;

    IERC20 public immutable usdc;
    address public immutable settler;
    address public immutable arbitrator;
    address public immutable feeRecipient;
    uint256 public immutable commission;
    uint64 public immutable coolOffChecked;
    uint64 public immutable coolOffUnchecked;

    mapping(bytes32 => Task) private _tasks;

    error TaskExists();
    error ZeroHelper();
    error FeeBelowCommission();
    error NotHelper();
    error NotSettler();
    error NotArbitrator();
    error NotParty();
    error WrongState(State state);
    error CoolOffOver();
    error TooEarly(uint64 settleableAt);

    constructor(
        address usdc_,
        address settler_,
        address arbitrator_,
        address feeRecipient_,
        uint256 commission_,
        uint64 coolOffChecked_,
        uint64 coolOffUnchecked_
    ) {
        require(usdc_ != address(0) && settler_ != address(0) && arbitrator_ != address(0) && feeRecipient_ != address(0));
        usdc = IERC20(usdc_);
        settler = settler_;
        arbitrator = arbitrator_;
        feeRecipient = feeRecipient_;
        commission = commission_;
        coolOffChecked = coolOffChecked_;
        coolOffUnchecked = coolOffUnchecked_;
    }

    /// @notice Hedera only: associate this contract with the Token Service token. Anyone may call it.
    /// The result is ignored, so it is harmless on a chain whose token has no such function.
    function associate() external {
        // solhint-disable-next-line avoid-low-level-calls
        (bool ok,) = address(usdc).call(abi.encodeWithSignature("associate()"));
        ok; // ignored on purpose
    }

    /// @inheritdoc IHeldEscrow
    function open(bytes32 taskId, address helper, bytes calldata helperName, uint256 amount, uint256 fee, uint64 deadline)
        external
    {
        Task storage t = _tasks[taskId];
        if (t.state != State.None) revert TaskExists();
        if (helper == address(0)) revert ZeroHelper();
        if (fee < commission) revert FeeBelowCommission();

        t.payer = msg.sender;
        t.helper = helper;
        t.amount = amount;
        t.fee = fee;
        t.deadline = deadline;
        t.state = State.Funded;

        usdc.safeTransferFrom(msg.sender, address(this), amount + fee);
        emit TaskOpened(taskId, msg.sender, helper, helperName, amount, fee, deadline);
    }

    /// @inheritdoc IHeldEscrow
    function reportDone(bytes32 taskId, bytes32 proofHash) external {
        Task storage t = _tasks[taskId];
        if (msg.sender != t.helper) revert NotHelper();
        if (t.state != State.Funded) revert WrongState(t.state);
        t.state = State.Reported;
        t.proofHash = proofHash;
        emit DoneReported(taskId, proofHash);
    }

    /// @inheritdoc IHeldEscrow
    function proposeRelease(bytes32 taskId, bool checkedIndependently) external {
        if (msg.sender != settler) revert NotSettler();
        Task storage t = _tasks[taskId];
        State s = t.state;
        if (!(s == State.Funded || s == State.Reported || _firstFreeze(t))) revert WrongState(s);
        // forge-lint: disable-next-line(unsafe-typecast) -- a uint64 timestamp outlives this contract
        uint64 at = uint64(block.timestamp) + (checkedIndependently ? coolOffChecked : coolOffUnchecked);
        t.state = State.ReleaseProposed;
        t.settleableAt = at;
        emit ReleaseProposed(taskId, checkedIndependently, at);
    }

    /// @inheritdoc IHeldEscrow
    function proposeRefund(bytes32 taskId) external {
        if (msg.sender != settler) revert NotSettler();
        Task storage t = _tasks[taskId];
        State s = t.state;
        if (!(s == State.Funded || _firstFreeze(t))) revert WrongState(s);
        // forge-lint: disable-next-line(unsafe-typecast) -- a uint64 timestamp outlives this contract
        uint64 at = uint64(block.timestamp) + coolOffChecked;
        t.state = State.RefundProposed;
        t.settleableAt = at;
        emit RefundProposed(taskId, at);
    }

    /// @inheritdoc IHeldEscrow
    function object(bytes32 taskId) external {
        Task storage t = _tasks[taskId];
        if (msg.sender != t.payer && msg.sender != t.helper) revert NotParty();
        if (t.state != State.ReleaseProposed && t.state != State.RefundProposed) revert WrongState(t.state);
        if (block.timestamp >= t.settleableAt) revert CoolOffOver();
        t.state = State.Frozen;
        t.settleableAt = 0;
        uint8 n = t.objections + 1;
        t.objections = n;
        emit Objected(taskId, msg.sender, n);
    }

    /// @inheritdoc IHeldEscrow
    function resolve(bytes32 taskId, bool toHelper) external {
        if (msg.sender != arbitrator) revert NotArbitrator();
        Task storage t = _tasks[taskId];
        if (t.state != State.Frozen || t.objections < 2) revert WrongState(t.state);
        emit Resolved(taskId, toHelper);
        _pay(taskId, t, toHelper);
    }

    /// @inheritdoc IHeldEscrow
    function settle(bytes32 taskId) external {
        Task storage t = _tasks[taskId];
        State s = t.state;
        if (s != State.ReleaseProposed && s != State.RefundProposed) revert WrongState(s);
        if (block.timestamp < t.settleableAt) revert TooEarly(t.settleableAt);
        _pay(taskId, t, s == State.ReleaseProposed);
    }

    /// @inheritdoc IHeldEscrow
    function getTask(bytes32 taskId) external view returns (Task memory) {
        return _tasks[taskId];
    }

    function _firstFreeze(Task storage t) private view returns (bool) {
        return t.state == State.Frozen && t.objections == 1;
    }

    function _pay(bytes32 taskId, Task storage t, bool toHelper) private {
        t.state = State.Settled;
        t.settleableAt = 0;
        uint256 total = t.amount + t.fee;
        if (toHelper) {
            uint256 c = commission;
            uint256 toHelperAmount = total - c;
            usdc.safeTransfer(t.helper, toHelperAmount);
            if (c > 0) usdc.safeTransfer(feeRecipient, c);
            emit Settled(taskId, true, toHelperAmount, c, 0);
        } else {
            usdc.safeTransfer(t.payer, total);
            emit Settled(taskId, false, 0, 0, total);
        }
    }
}
