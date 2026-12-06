// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IHeldVault} from "../src/interfaces/IHeldVault.sol";
import {IHeldEscrow} from "../src/interfaces/IHeldEscrow.sol";
import {HeldEscrow} from "../src/HeldEscrow.sol";
import {HeldVaultHedera} from "../src/HeldVaultHedera.sol";

/// A Token Service token stand-in: ERC-20 with 6 decimals plus HIP-719 associate().
contract HtsUsdcMock is ERC20 {
    uint256 public associateCalls;

    constructor() ERC20("x", "x") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function associate() external returns (int64) {
        associateCalls++;
        return 22;
    }
}

/// SaucerSwap V1 router stand-in: a fixed price, swapETHForExactTokens refunds unused value like the real one.
contract SaucerRouterMock {
    HtsUsdcMock public immutable usdc;
    address public immutable whbar;
    uint256 public tinybarPerUsdc; // tinybar per 1 USDC (1e6 units)
    uint256 public lastValue;

    constructor(HtsUsdcMock usdc_, address whbar_, uint256 price) {
        (usdc, whbar, tinybarPerUsdc) = (usdc_, whbar_, price);
    }

    function setPrice(uint256 p) external {
        tinybarPerUsdc = p;
    }

    function getAmountsIn(uint256 amountOut, address[] calldata path) public view returns (uint256[] memory a) {
        require(path.length == 2 && path[0] == whbar && path[1] == address(usdc), "path");
        a = new uint256[](2);
        a[0] = (amountOut * tinybarPerUsdc + 1e6 - 1) / 1e6;
        a[1] = amountOut;
    }

    function swapETHForExactTokens(uint256 amountOut, address[] calldata path, address to, uint256 deadline)
        external
        payable
        returns (uint256[] memory a)
    {
        require(deadline >= block.timestamp, "EXPIRED");
        lastValue = msg.value;
        a = getAmountsIn(amountOut, path);
        require(a[0] <= msg.value, "UniswapV2Router: EXCESSIVE_INPUT_AMOUNT");
        usdc.mint(to, amountOut);
        if (msg.value > a[0]) {
            (bool ok,) = msg.sender.call{value: msg.value - a[0]}("");
            require(ok, "refund");
        }
    }
}

contract HeldVaultHederaTest is Test {
    address owner = makeAddr("owner");
    address controller = makeAddr("controller");
    address settler = makeAddr("settler");
    address arbitrator = makeAddr("arbitrator");
    address feeTo = makeAddr("fee");
    address helper = makeAddr("helper");
    address whbar = address(0x3ad2);

    HtsUsdcMock usdc;
    SaucerRouterMock router;
    HeldEscrow esc;
    HeldVaultHedera vault;

    uint256 constant HBAR = 1e8; // tinybar
    uint256 constant PRICE = 41_666_667; // ~0.4167 HBAR per USDC, like the test pool (1 HBAR ~ 2.4 USDC)

    function setUp() public {
        vm.warp(1_765_000_000);
        usdc = new HtsUsdcMock();
        router = new SaucerRouterMock(usdc, whbar, PRICE);
        esc = new HeldEscrow(address(usdc), settler, arbitrator, feeTo, 1e6, 120, 300);
        vault = new HeldVaultHedera(
            owner,
            controller,
            address(esc),
            address(usdc),
            IHeldVault.Caps(150e6, 150e6, 150e6),
            IHeldVault.Caps(50e6, 100e6, 100e6),
            10e6,
            whbar,
            address(router)
        );
        usdc.mint(address(vault), 6e6);
        vm.deal(address(vault), 15 * HBAR);
    }

    function _req(bytes32 id, uint256 amount, uint256 fee, uint256 maxIn)
        internal
        view
        returns (IHeldVault.TaskRequest memory)
    {
        return IHeldVault.TaskRequest({
            taskId: id,
            helperName: hex"026a6f0768656c646170700365746800", // jo.heldapp.eth
            helper: helper,
            amount: amount,
            fee: fee,
            deadline: uint64(block.timestamp + 1 days),
            maxIn: maxIn
        });
    }

    function _fund(IHeldVault.TaskRequest memory t) internal {
        vm.prank(controller);
        vault.fundTask(t, "");
    }

    function test_setupAssociatesOnce() public {
        vault.setup();
        assertEq(usdc.associateCalls(), 1);
        assertTrue(vault.isSetUp());
        vm.expectRevert(bytes("set up"));
        vault.setup();
    }

    function test_buysExactShortfallAndOpensTask() public {
        uint256 quote = vault.quote(4e6);
        assertEq(quote, router.getAmountsIn(4e6, _path())[0]);
        IHeldVault.TaskRequest memory t = _req(keccak256("t1"), 8e6, 2e6, quote * 102 / 100);

        vm.expectEmit(true, true, false, true, address(vault));
        emit IHeldVault.TaskFunded(t.taskId, helper, 8e6, 2e6, 2, 4e6, quote);
        _fund(t);

        assertEq(usdc.balanceOf(address(vault)), 0, "vault spent all USDC");
        assertEq(usdc.balanceOf(address(esc)), 10e6, "escrow holds amount + fee");
        IHeldEscrow.Task memory task = esc.getTask(t.taskId);
        assertEq(uint8(task.state), uint8(IHeldEscrow.State.Funded));
        assertEq(task.payer, address(vault));
        assertEq(task.helper, helper);
        (uint256 day,, uint256 serverDay,) = vault.spent();
        assertEq(day, 10e6);
        assertEq(serverDay, 10e6);
    }

    function test_unusedHbarRefundedToVault() public {
        uint256 quote = vault.quote(4e6);
        uint256 maxIn = 5 * HBAR; // far above the quote
        _fund(_req(keccak256("t2"), 8e6, 2e6, maxIn));
        assertEq(router.lastValue(), maxIn, "sent maxIn");
        assertEq(address(vault).balance, 15 * HBAR - quote, "only the quote was spent");
        assertEq(address(router).balance, quote);
    }

    function test_noShortfallNoSwap() public {
        usdc.mint(address(vault), 10e6);
        _fund(_req(keccak256("t3"), 8e6, 2e6, 0));
        assertEq(address(vault).balance, 15 * HBAR);
        assertEq(router.lastValue(), 0);
    }

    function test_revertsWhenPriceAboveLimit() public {
        uint256 quote = vault.quote(4e6);
        IHeldVault.TaskRequest memory t = _req(keccak256("t4"), 8e6, 2e6, quote - 1);
        vm.prank(controller);
        vm.expectRevert(IHeldVault.PriceAboveLimit.selector);
        vault.fundTask(t, "");
        // The price moved after the quote: same result.
        router.setPrice(PRICE * 2);
        t.maxIn = quote * 102 / 100;
        vm.prank(controller);
        vm.expectRevert(IHeldVault.PriceAboveLimit.selector);
        vault.fundTask(t, "");
    }

    function test_revertsOverServerCap() public {
        usdc.mint(address(vault), 100e6);
        IHeldVault.TaskRequest memory t = _req(keccak256("t5"), 41e6, 10e6, 0); // 51 > 50 per task
        vm.prank(controller);
        vm.expectRevert(abi.encodeWithSelector(IHeldVault.OverCap.selector, uint8(1)));
        vault.fundTask(t, "");

        _fund(_req(keccak256("t6"), 40e6, 10e6, 0)); // 50, at the cap
        _fund(_req(keccak256("t7"), 40e6, 10e6, 0)); // 100 today, at the day cap
        vm.prank(controller);
        vm.expectRevert(abi.encodeWithSelector(IHeldVault.OverCap.selector, uint8(2)));
        vault.fundTask(_req(keccak256("t8"), 1e6, 1e6, 0), "");
    }

    function test_revertsWhenVaultHasTooLittleHbar() public {
        vm.deal(address(vault), 1);
        uint256 quote = vault.quote(4e6);
        vm.prank(controller);
        vm.expectRevert(abi.encodeWithSelector(HeldVaultHedera.NotEnoughHbar.selector, uint256(1), quote));
        vault.fundTask(_req(keccak256("t9"), 8e6, 2e6, quote * 2), "");
    }

    function test_sendsWhatItHasWhenBelowMaxIn() public {
        uint256 quote = vault.quote(4e6);
        vm.deal(address(vault), quote + 10);
        _fund(_req(keccak256("t10"), 8e6, 2e6, 100 * HBAR));
        assertEq(router.lastValue(), quote + 10);
        assertEq(address(vault).balance, 10);
    }

    function test_onlyController() public {
        vm.expectRevert(IHeldVault.NotController.selector);
        vault.fundTask(_req(keccak256("t11"), 8e6, 2e6, 0), "");
    }

    function test_ownerWithdrawsHbar() public {
        vm.expectRevert(IHeldVault.NotOwner.selector);
        vault.withdrawHbar(payable(owner), HBAR);
        vm.prank(owner);
        vault.withdrawHbar(payable(owner), HBAR);
        assertEq(owner.balance, HBAR);
    }

    function test_fullTaskReleasesToHelper() public {
        IHeldVault.TaskRequest memory t = _req(keccak256("t12"), 8e6, 2e6, 5 * HBAR);
        _fund(t);
        vm.prank(helper);
        esc.reportDone(t.taskId, keccak256("proof"));
        vm.prank(settler);
        esc.proposeRelease(t.taskId, true);
        vm.warp(block.timestamp + 120);
        esc.settle(t.taskId);
        assertEq(usdc.balanceOf(helper), 9e6);
        assertEq(usdc.balanceOf(feeTo), 1e6);
    }

    /// On Hedera a STATICCALL to 0x100 burns all the gas it is given (seen live, tx 0xf16e9910…), so
    /// OpenZeppelin's P256.verify never reaches its Solidity fallback. `INVALID` at 0x100 does the same here.
    /// Skipped until HeldVaultBase gains a `_verifyP256` hook that HeldVaultHedera overrides with
    /// P256.verifySolidity (patch: chain/hedera/p256-hook.patch). Remove the skip once it lands.
    function test_phoneTier_survivesHederaPrecompileAddress() public {
        vm.skip(true);
        vm.etch(address(0x100), hex"fe");
        uint256 pk = 0xA11CE5EC7E7;
        (uint256 x, uint256 y) = vm.publicKeyP256(pk);
        vm.prank(owner);
        vault.setApprovalKey(bytes32(x), bytes32(y));
        IHeldVault.TaskRequest memory t = _req(keccak256("p1"), 1e6, 1e6, 0);
        (bytes32 r, bytes32 s) = vm.signP256(pk, vault.approvalDigest(t));
        uint256 n = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551;
        if (uint256(s) > n / 2) s = bytes32(n - uint256(s));
        vm.prank(controller);
        vault.fundTask{gas: 3_000_000}(t, abi.encodePacked(r, s));
        assertEq(vault.approvalNonce(), 1);
    }

    function _path() internal view returns (address[] memory p) {
        p = new address[](2);
        p[0] = whbar;
        p[1] = address(usdc);
    }
}
