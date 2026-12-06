// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test, Vm} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {HeldEscrow} from "../../src/HeldEscrow.sol";
import {HeldVaultSepolia} from "../../src/HeldVaultSepolia.sol";
import {IHeldVault} from "../../src/interfaces/IHeldVault.sol";
import {IHeldEscrow} from "../../src/interfaces/IHeldEscrow.sol";

/// Runs against live Sepolia state: real USDC, WETH, Uniswap v3 pool and ENS Universal Resolver.
/// Run with: FOUNDRY_PROFILE=fork forge test
contract HeldVaultSepoliaForkTest is Test {
    address constant USDC = 0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238;
    address constant WETH = 0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14;
    address constant ROUTER = 0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E;
    address constant POOL = 0x3289680dD4d6C10bb19b899729cda5eEF58AEfF1;
    address constant UR = 0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe;
    address constant UR_HELPER = 0x2222222222222222222222222222222222222222;
    // DNS-encoded "ur.integration-tests.eth"
    bytes constant UR_NAME = hex"02757211696e746567726174696f6e2d74657374730365746800";
    uint256 constant N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551;
    uint256 constant PHONE_PK = 0xA11CE5EC7E7;

    address owner = makeAddr("owner");
    address controller = makeAddr("controller");
    address settler = makeAddr("settler");
    address feeRecipient = makeAddr("fee");

    HeldEscrow esc;
    HeldVaultSepolia vault;

    function setUp() public {
        vm.createSelectFork("sepolia");
        esc = new HeldEscrow(USDC, settler, makeAddr("arb"), feeRecipient, 1e6, 120, 300);
        vault = new HeldVaultSepolia(
            owner,
            controller,
            address(esc),
            USDC,
            IHeldVault.Caps(150e6, 250e6, 250e6),
            IHeldVault.Caps(50e6, 100e6, 100e6),
            10e6,
            WETH,
            ROUTER,
            500,
            UR
        );
        deal(WETH, address(vault), 0.005 ether);
    }

    function _req(bytes32 id, uint256 amount, uint256 fee, uint256 maxIn)
        internal
        view
        returns (IHeldVault.TaskRequest memory)
    {
        return IHeldVault.TaskRequest({
            taskId: id,
            helperName: UR_NAME,
            helper: UR_HELPER,
            amount: amount,
            fee: fee,
            deadline: uint64(vm.getBlockTimestamp() + 1 days),
            maxIn: maxIn
        });
    }

    function test_fork_resolveHelper() public view {
        assertEq(vault.resolveHelper(UR_NAME), UR_HELPER);
        // an unregistered name resolves to nothing
        assertEq(vault.resolveHelper(hex"106e6f2d737563682d6e616d652d3939390768656c646170700365746800"), address(0));
    }

    function test_fork_fundTask_swapsExactShortfall_andOpens() public {
        // vault already holds 10 USDC: shortfall is 33 - 10 = 23 USDC
        vm.prank(POOL);
        IERC20(USDC).transfer(address(vault), 10e6);
        uint256 wethBefore = IERC20(WETH).balanceOf(address(vault));

        IHeldVault.TaskRequest memory t = _req(keccak256("fork-1"), 30e6, 3e6, 0.002 ether);
        vm.recordLogs();
        vm.prank(controller);
        vault.fundTask(t, "");

        uint256 spentIn = wethBefore - IERC20(WETH).balanceOf(address(vault));
        assertGt(spentIn, 0);
        assertLe(spentIn, 0.002 ether);
        assertEq(IERC20(USDC).balanceOf(address(vault)), 0, "exactly the shortfall was bought");
        assertEq(IERC20(USDC).balanceOf(address(esc)), 33e6);
        assertEq(IERC20(WETH).allowance(address(vault), ROUTER), 0);

        IHeldEscrow.Task memory task = esc.getTask(t.taskId);
        assertEq(task.helper, UR_HELPER);
        assertEq(task.payer, address(vault));
        assertEq(uint8(task.state), uint8(IHeldEscrow.State.Funded));

        // the event reports the shortfall and the WETH spent
        Vm.Log[] memory logs = vm.getRecordedLogs();
        bool found;
        for (uint256 i; i < logs.length; i++) {
            if (logs[i].emitter == address(vault) && logs[i].topics[0] == IHeldVault.TaskFunded.selector) {
                (,,, uint256 shortfall, uint256 spent) = abi.decode(logs[i].data, (uint256, uint256, uint8, uint256, uint256));
                assertEq(shortfall, 23e6);
                assertEq(spent, spentIn);
                found = true;
            }
        }
        assertTrue(found);

        // and the escrow releases it
        vm.prank(settler);
        esc.proposeRelease(t.taskId, true);
        vm.warp(vm.getBlockTimestamp() + 120);
        esc.settle(t.taskId);
        assertEq(IERC20(USDC).balanceOf(feeRecipient), 1e6);
    }

    function test_fork_priceAboveLimit() public {
        IHeldVault.TaskRequest memory t = _req(keccak256("fork-2"), 30e6, 3e6, 1000); // 1000 wei cannot buy 33 USDC
        vm.prank(controller);
        vm.expectRevert(IHeldVault.PriceAboveLimit.selector);
        vault.fundTask(t, "");
    }

    function test_fork_helperMismatch() public {
        IHeldVault.TaskRequest memory t = _req(keccak256("fork-3"), 30e6, 3e6, 0.002 ether);
        t.helper = makeAddr("impostor");
        vm.prank(controller);
        vm.expectRevert(IHeldVault.HelperMismatch.selector);
        vault.fundTask(t, "");
    }

    function test_fork_phoneTier() public {
        (uint256 x, uint256 y) = vm.publicKeyP256(PHONE_PK);
        vm.prank(owner);
        vault.setApprovalKey(bytes32(x), bytes32(y));
        IHeldVault.TaskRequest memory t = _req(keccak256("fork-4"), 120e6, 5e6, 0.004 ether);
        (bytes32 r, bytes32 s) = vm.signP256(PHONE_PK, vault.approvalDigest(t));
        if (uint256(s) > N / 2) s = bytes32(N - uint256(s));
        vm.prank(controller);
        vault.fundTask(t, abi.encodePacked(r, s));
        assertEq(vault.approvalNonce(), 1);
        assertEq(IERC20(USDC).balanceOf(address(esc)), 125e6);
    }

    function test_fork_serverOverCap() public {
        IHeldVault.TaskRequest memory t = _req(keccak256("fork-5"), 50e6, 1e6, 0.002 ether);
        vm.prank(controller);
        vm.expectRevert(abi.encodeWithSelector(IHeldVault.OverCap.selector, uint8(1)));
        vault.fundTask(t, "");
    }
}
