// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {P256} from "@openzeppelin/contracts/utils/cryptography/P256.sol";
import {IHeldVault} from "./interfaces/IHeldVault.sol";
import {IHeldEscrow} from "./interfaces/IHeldEscrow.sol";

/// @title HeldVaultBase
/// @notice A user's spending vault on one payment rail. HELD's server key (the controller) can call
/// only `fundTask`, which checks the phone's P-256 approval or the smaller server-alone caps, buys any
/// USDC shortfall and opens the task in the escrow. Each rail fills in two hooks: how the helper's
/// address is found and how the shortfall is bought.
abstract contract HeldVaultBase is IHeldVault {
    using SafeERC20 for IERC20;

    uint8 internal constant TIER_PHONE = 1;
    uint8 internal constant TIER_SERVER = 2;

    address private immutable _owner;
    address private immutable _controller;
    address private immutable _escrow;
    address private immutable _usdc;

    uint256 private immutable _phonePerTask;
    uint256 private immutable _phonePerDay;
    uint256 private immutable _phonePerWeek;
    uint256 private immutable _serverPerTask;
    uint256 private immutable _serverPerDay;
    uint256 private immutable _serverPerWeek;
    uint256 private immutable _maxFee;

    bytes32 private _qx;
    bytes32 private _qy;
    uint256 private _nonce;
    bool public paused;

    uint256 private _dayIndex;
    uint256 private _weekIndex;
    uint256 private _day;
    uint256 private _week;
    uint256 private _serverDay;
    uint256 private _serverWeek;

    /// @notice Emitted when the owner moves tokens out of the vault.
    event Withdrawn(address indexed token, address indexed to, uint256 amount);

    modifier onlyOwner() {
        if (msg.sender != _owner) revert NotOwner();
        _;
    }

    constructor(
        address owner_,
        address controller_,
        address escrow_,
        address usdc_,
        Caps memory phoneCaps,
        Caps memory serverCaps,
        uint256 maxFee_
    ) {
        require(owner_ != address(0) && controller_ != address(0) && escrow_ != address(0) && usdc_ != address(0));
        _owner = owner_;
        _controller = controller_;
        _escrow = escrow_;
        _usdc = usdc_;
        _phonePerTask = phoneCaps.perTask;
        _phonePerDay = phoneCaps.perDay;
        _phonePerWeek = phoneCaps.perWeek;
        _serverPerTask = serverCaps.perTask;
        _serverPerDay = serverCaps.perDay;
        _serverPerWeek = serverCaps.perWeek;
        _maxFee = maxFee_;
    }

    // ---------------------------------------------------------------- controller

    /// @inheritdoc IHeldVault
    function fundTask(TaskRequest calldata t, bytes calldata phoneApproval) external {
        if (msg.sender != _controller) revert NotController();
        if (paused) revert IsPaused();

        uint8 tier = _checkApproval(t, phoneApproval);
        uint256 x = t.amount + t.fee;
        _checkAndCountCaps(x, t.fee, tier);

        address helper = _helperAddress(t);
        if (helper == address(0)) revert HelperMismatch();

        (uint256 shortfall, uint256 spentIn) = _coverShortfall(x, t.maxIn);
        _openInEscrow(t, helper, x);

        emit TaskFunded(t.taskId, helper, t.amount, t.fee, tier, shortfall, spentIn);
    }

    // ---------------------------------------------------------------- owner

    /// @inheritdoc IHeldVault
    function setApprovalKey(bytes32 qx, bytes32 qy) external onlyOwner {
        _qx = qx;
        _qy = qy;
        emit ApprovalKeySet(qx, qy);
    }

    /// @inheritdoc IHeldVault
    function setPaused(bool paused_) external onlyOwner {
        paused = paused_;
        emit PausedSet(paused_);
    }

    /// @notice The owner objects to a task this vault paid for, during its cool-off.
    function objectTo(bytes32 taskId) external onlyOwner {
        IHeldEscrow(_escrow).object(taskId);
    }

    /// @notice The owner takes an ERC-20 token out of the vault.
    function withdraw(address token, address to, uint256 amount) external onlyOwner {
        IERC20(token).safeTransfer(to, amount);
        emit Withdrawn(token, to, amount);
    }

    // ---------------------------------------------------------------- views

    /// @inheritdoc IHeldVault
    function approvalDigest(TaskRequest calldata t) external view returns (bytes32) {
        return _approvalDigest(t);
    }

    /// @inheritdoc IHeldVault
    function approvalNonce() external view returns (uint256) {
        return _nonce;
    }

    /// @inheritdoc IHeldVault
    function approvalKey() external view returns (bytes32 qx, bytes32 qy) {
        return (_qx, _qy);
    }

    /// @inheritdoc IHeldVault
    function caps() external view returns (Caps memory phone, Caps memory server, uint256 maxFee) {
        phone = Caps(_phonePerTask, _phonePerDay, _phonePerWeek);
        server = Caps(_serverPerTask, _serverPerDay, _serverPerWeek);
        maxFee = _maxFee;
    }

    /// @inheritdoc IHeldVault
    function spent() external view returns (uint256 day, uint256 week, uint256 serverDay, uint256 serverWeek) {
        if (_dayIndex == block.timestamp / 1 days) (day, serverDay) = (_day, _serverDay);
        if (_weekIndex == block.timestamp / 7 days) (week, serverWeek) = (_week, _serverWeek);
    }

    /// @inheritdoc IHeldVault
    function owner() external view returns (address) {
        return _owner;
    }

    /// @inheritdoc IHeldVault
    function controller() external view returns (address) {
        return _controller;
    }

    /// @inheritdoc IHeldVault
    function escrow() external view returns (address) {
        return _escrow;
    }

    /// @inheritdoc IHeldVault
    function usdc() external view returns (address) {
        return _usdc;
    }

    // ---------------------------------------------------------------- hooks

    /// @dev The helper's payout address on this chain. Return zero (or revert HelperMismatch) to refuse.
    function _helperAddress(TaskRequest calldata t) internal view virtual returns (address);

    /// @dev Buy exactly `shortfall` USDC into this vault, spending at most `maxIn`; revert PriceAboveLimit otherwise.
    function _buyShortfall(uint256 shortfall, uint256 maxIn) internal virtual returns (uint256 spentIn);

    /// @dev The P-256 check. The default uses the chain's precompile and falls back to Solidity.
    /// A chain where calling the precompile's address is unsafe overrides this.
    function _verifyP256(bytes32 h, bytes32 r, bytes32 s, bytes32 qx, bytes32 qy) internal view virtual returns (bool) {
        return P256.verify(h, r, s, qx, qy);
    }

    // ---------------------------------------------------------------- internals

    function _approvalDigest(TaskRequest calldata t) internal view returns (bytes32) {
        // Eleven 32-byte big-endian words, 352 bytes; split in two only to keep the stack shallow.
        bytes memory head = abi.encode(address(this), block.chainid, _nonce, uint256(1), t.taskId);
        bytes memory tail =
            abi.encode(sha256(t.helperName), t.helper, t.amount, t.fee, uint256(t.deadline), t.maxIn);
        return sha256(bytes.concat(head, tail));
    }

    function _coverShortfall(uint256 x, uint256 maxIn) internal returns (uint256 shortfall, uint256 spentIn) {
        uint256 balance = IERC20(_usdc).balanceOf(address(this));
        if (balance < x) {
            shortfall = x - balance;
            spentIn = _buyShortfall(shortfall, maxIn);
        }
    }

    function _openInEscrow(TaskRequest calldata t, address helper, uint256 x) internal {
        IERC20(_usdc).forceApprove(_escrow, x);
        IHeldEscrow(_escrow).open(t.taskId, helper, t.helperName, t.amount, t.fee, t.deadline);
    }

    function _checkApproval(TaskRequest calldata t, bytes calldata approval) internal returns (uint8) {
        if (approval.length == 0) return TIER_SERVER;
        if (approval.length != 64) revert BadApproval();
        bytes32 qx = _qx;
        bytes32 qy = _qy;
        if (qx == bytes32(0) && qy == bytes32(0)) revert BadApproval();
        bytes32 r = bytes32(approval[0:32]);
        bytes32 s = bytes32(approval[32:64]);
        if (!_verifyP256(_approvalDigest(t), r, s, qx, qy)) revert BadApproval();
        unchecked {
            ++_nonce;
        }
        return TIER_PHONE;
    }

    function _checkAndCountCaps(uint256 x, uint256 fee, uint8 tier) internal {
        if (fee > _maxFee) revert FeeTooHigh();

        uint256 dayIdx = block.timestamp / 1 days;
        uint256 weekIdx = block.timestamp / 7 days;
        if (_dayIndex != dayIdx) {
            _dayIndex = dayIdx;
            _day = 0;
            _serverDay = 0;
        }
        if (_weekIndex != weekIdx) {
            _weekIndex = weekIdx;
            _week = 0;
            _serverWeek = 0;
        }

        if (tier == TIER_SERVER) {
            if (x > _serverPerTask) revert OverCap(1);
            if (_serverDay + x > _serverPerDay) revert OverCap(2);
            if (_serverWeek + x > _serverPerWeek) revert OverCap(3);
            _serverDay += x;
            _serverWeek += x;
        } else {
            if (x > _phonePerTask) revert OverCap(1);
        }
        if (_day + x > _phonePerDay) revert OverCap(2);
        if (_week + x > _phonePerWeek) revert OverCap(3);
        _day += x;
        _week += x;
    }
}
