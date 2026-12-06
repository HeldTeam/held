// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {HeldVaultBase} from "../../src/HeldVaultBase.sol";
import {IHeldEscrow} from "../../src/interfaces/IHeldEscrow.sol";

contract MockUSDC is ERC20 {
    constructor() ERC20("Mock USDC", "mUSDC") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/// Records the last open() call and pulls amount + fee like the real escrow.
contract MockEscrow {
    bytes32 public lastTaskId;
    address public lastHelper;
    bytes public lastHelperName;
    uint256 public lastAmount;
    uint256 public lastFee;
    uint64 public lastDeadline;
    address public lastPayer;
    bytes32 public lastObjected;
    IERC20 public immutable token;

    constructor(IERC20 token_) {
        token = token_;
    }

    function open(bytes32 taskId, address helper, bytes calldata helperName, uint256 amount, uint256 fee, uint64 deadline)
        external
    {
        (lastTaskId, lastHelper, lastHelperName, lastAmount, lastFee, lastDeadline, lastPayer) =
            (taskId, helper, helperName, amount, fee, deadline, msg.sender);
        token.transferFrom(msg.sender, address(this), amount + fee);
    }

    function object(bytes32 taskId) external {
        lastObjected = taskId;
    }
}

/// A vault whose hooks are test-controlled: the helper can be overridden and the shortfall is minted.
contract MockVault is HeldVaultBase {
    address public helperOverride;
    bool public useOverride;
    uint256 public lastShortfall;
    uint256 public lastMaxIn;
    uint256 public pricePerUsdc = 1; // spentIn = shortfall * pricePerUsdc

    constructor(
        address owner_,
        address controller_,
        address escrow_,
        address usdc_,
        Caps memory phoneCaps,
        Caps memory serverCaps,
        uint256 maxFee_
    ) HeldVaultBase(owner_, controller_, escrow_, usdc_, phoneCaps, serverCaps, maxFee_) {}

    function setHelperOverride(address h) external {
        helperOverride = h;
        useOverride = true;
    }

    function setPrice(uint256 p) external {
        pricePerUsdc = p;
    }

    function _helperAddress(TaskRequest calldata t) internal view override returns (address) {
        return useOverride ? helperOverride : t.helper;
    }

    function _buyShortfall(uint256 shortfall, uint256 maxIn) internal override returns (uint256 spentIn) {
        lastShortfall = shortfall;
        lastMaxIn = maxIn;
        spentIn = shortfall * pricePerUsdc;
        if (spentIn > maxIn) revert PriceAboveLimit();
        MockUSDC(this.usdc()).mint(address(this), shortfall);
    }
}
