// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {HeldEscrow} from "../src/HeldEscrow.sol";
import {IHeldEscrow} from "../src/interfaces/IHeldEscrow.sol";
import {MockUSDC} from "./mocks/Mocks.sol";

contract AssociatingToken is MockUSDC {
    uint256 public associateCalls;

    function associate() external returns (int64) {
        associateCalls++;
        return 22;
    }
}

contract HeldEscrowTest is Test {
    MockUSDC usdc;
    HeldEscrow esc;
    address payer = makeAddr("payer");
    address helper = makeAddr("helper");
    address settler = makeAddr("settler");
    address arbitrator = makeAddr("arbitrator");
    address feeRecipient = makeAddr("fee");
    address stranger = makeAddr("stranger");
    bytes32 id = keccak256("task-1");
    bytes name = hex"046d6972610768656c646170700365746800";

    uint256 constant AMOUNT = 30e6;
    uint256 constant FEE = 3e6;
    uint256 constant COMMISSION = 1e6;

    function setUp() public {
        vm.warp(1_765_000_000);
        usdc = new MockUSDC();
        esc = new HeldEscrow(address(usdc), settler, arbitrator, feeRecipient, COMMISSION, 120, 300);
        usdc.mint(payer, 1000e6);
        vm.prank(payer);
        usdc.approve(address(esc), type(uint256).max);
    }

    function _open() internal {
        vm.prank(payer);
        esc.open(id, helper, name, AMOUNT, FEE, uint64(vm.getBlockTimestamp() + 1 days));
    }

    function _state() internal view returns (IHeldEscrow.State) {
        return esc.getTask(id).state;
    }

    // ------------------------------------------------------------ open

    function test_open() public {
        uint64 dl = uint64(vm.getBlockTimestamp() + 1 days);
        vm.expectEmit(address(esc));
        emit IHeldEscrow.TaskOpened(id, payer, helper, name, AMOUNT, FEE, dl);
        vm.prank(payer);
        esc.open(id, helper, name, AMOUNT, FEE, dl);
        IHeldEscrow.Task memory t = esc.getTask(id);
        assertEq(t.payer, payer);
        assertEq(t.helper, helper);
        assertEq(t.amount, AMOUNT);
        assertEq(t.fee, FEE);
        assertEq(t.deadline, dl);
        assertEq(uint8(t.state), uint8(IHeldEscrow.State.Funded));
        assertEq(usdc.balanceOf(address(esc)), AMOUNT + FEE);
    }

    function test_open_reverts() public {
        _open();
        vm.startPrank(payer);
        vm.expectRevert(HeldEscrow.TaskExists.selector);
        esc.open(id, helper, name, AMOUNT, FEE, 0);
        vm.expectRevert(HeldEscrow.ZeroHelper.selector);
        esc.open(keccak256("x"), address(0), name, AMOUNT, FEE, 0);
        vm.expectRevert(HeldEscrow.FeeBelowCommission.selector);
        esc.open(keccak256("x"), helper, name, AMOUNT, COMMISSION - 1, 0);
        esc.open(keccak256("x"), helper, name, AMOUNT, COMMISSION, 0); // fee == commission is fine
        vm.stopPrank();
    }

    // ------------------------------------------------------------ report

    function test_reportDone() public {
        _open();
        vm.expectRevert(HeldEscrow.NotHelper.selector);
        vm.prank(stranger);
        esc.reportDone(id, keccak256("proof"));
        vm.expectEmit(address(esc));
        emit IHeldEscrow.DoneReported(id, keccak256("proof"));
        vm.prank(helper);
        esc.reportDone(id, keccak256("proof"));
        assertEq(uint8(_state()), uint8(IHeldEscrow.State.Reported));
        assertEq(esc.getTask(id).proofHash, keccak256("proof"));
        vm.prank(helper);
        vm.expectRevert(abi.encodeWithSelector(HeldEscrow.WrongState.selector, IHeldEscrow.State.Reported));
        esc.reportDone(id, keccak256("proof"));
    }

    // ------------------------------------------------------------ release path, exact amounts

    function test_release_fromReported_checked() public {
        _open();
        vm.prank(helper);
        esc.reportDone(id, keccak256("proof"));
        uint64 at = uint64(vm.getBlockTimestamp() + 120);
        vm.expectEmit(address(esc));
        emit IHeldEscrow.ReleaseProposed(id, true, at);
        vm.prank(settler);
        esc.proposeRelease(id, true);
        assertEq(esc.getTask(id).settleableAt, at);

        vm.warp(at - 1);
        vm.expectRevert(abi.encodeWithSelector(HeldEscrow.TooEarly.selector, at));
        esc.settle(id);

        vm.warp(at);
        vm.expectEmit(address(esc));
        emit IHeldEscrow.Settled(id, true, AMOUNT + FEE - COMMISSION, COMMISSION, 0);
        vm.prank(stranger);
        esc.settle(id);
        assertEq(usdc.balanceOf(helper), 32e6);
        assertEq(usdc.balanceOf(feeRecipient), 1e6);
        assertEq(usdc.balanceOf(address(esc)), 0);
        assertEq(uint8(_state()), uint8(IHeldEscrow.State.Settled));

        vm.expectRevert(abi.encodeWithSelector(HeldEscrow.WrongState.selector, IHeldEscrow.State.Settled));
        esc.settle(id);
    }

    function test_release_fromFunded_unchecked_usesLongCoolOff() public {
        _open();
        vm.prank(settler);
        esc.proposeRelease(id, false);
        assertEq(esc.getTask(id).settleableAt, vm.getBlockTimestamp() + 300);
        vm.warp(vm.getBlockTimestamp() + 299);
        vm.expectRevert();
        esc.settle(id);
        vm.warp(vm.getBlockTimestamp() + 1);
        esc.settle(id);
        assertEq(usdc.balanceOf(helper), 32e6);
    }

    // ------------------------------------------------------------ refund path, exact amounts

    function test_refund() public {
        _open();
        uint256 before = usdc.balanceOf(payer);
        uint64 at = uint64(vm.getBlockTimestamp() + 120);
        vm.expectEmit(address(esc));
        emit IHeldEscrow.RefundProposed(id, at);
        vm.prank(settler);
        esc.proposeRefund(id);
        vm.warp(at);
        vm.expectEmit(address(esc));
        emit IHeldEscrow.Settled(id, false, 0, 0, AMOUNT + FEE);
        esc.settle(id);
        assertEq(usdc.balanceOf(payer), before + AMOUNT + FEE);
        assertEq(usdc.balanceOf(helper), 0);
        assertEq(usdc.balanceOf(feeRecipient), 0);
    }

    function test_refund_notFromReported() public {
        _open();
        vm.prank(helper);
        esc.reportDone(id, bytes32(0));
        vm.prank(settler);
        vm.expectRevert(abi.encodeWithSelector(HeldEscrow.WrongState.selector, IHeldEscrow.State.Reported));
        esc.proposeRefund(id);
    }

    // ------------------------------------------------------------ objections

    function test_firstObjection_settlerProposesAgainWithFreshCoolOff() public {
        _open();
        vm.prank(settler);
        esc.proposeRelease(id, true);
        vm.warp(vm.getBlockTimestamp() + 60);
        vm.expectEmit(address(esc));
        emit IHeldEscrow.Objected(id, payer, 1);
        vm.prank(payer);
        esc.object(id);
        IHeldEscrow.Task memory t = esc.getTask(id);
        assertEq(uint8(t.state), uint8(IHeldEscrow.State.Frozen));
        assertEq(t.objections, 1);
        assertEq(t.settleableAt, 0);

        vm.expectRevert(abi.encodeWithSelector(HeldEscrow.WrongState.selector, IHeldEscrow.State.Frozen));
        esc.settle(id);

        // settler can switch to a refund with a fresh cool-off
        vm.warp(vm.getBlockTimestamp() + 500);
        vm.prank(settler);
        esc.proposeRefund(id);
        assertEq(esc.getTask(id).settleableAt, vm.getBlockTimestamp() + 120);
        vm.warp(vm.getBlockTimestamp() + 120);
        esc.settle(id);
        assertEq(usdc.balanceOf(address(esc)), 0);
    }

    function test_firstObjection_thenReleaseAgain() public {
        _open();
        vm.prank(settler);
        esc.proposeRefund(id);
        vm.prank(helper);
        esc.object(id);
        vm.prank(settler);
        esc.proposeRelease(id, true);
        vm.warp(vm.getBlockTimestamp() + 120);
        esc.settle(id);
        assertEq(usdc.balanceOf(helper), 32e6);
    }

    function test_secondObjection_onlyArbitrator_toHelper() public {
        _open();
        vm.prank(settler);
        esc.proposeRelease(id, true);
        vm.prank(payer);
        esc.object(id);
        vm.prank(settler);
        esc.proposeRelease(id, true);
        vm.expectEmit(address(esc));
        emit IHeldEscrow.Objected(id, payer, 2);
        vm.prank(payer);
        esc.object(id);
        assertEq(esc.getTask(id).objections, 2);

        vm.startPrank(settler);
        vm.expectRevert(abi.encodeWithSelector(HeldEscrow.WrongState.selector, IHeldEscrow.State.Frozen));
        esc.proposeRelease(id, true);
        vm.expectRevert(abi.encodeWithSelector(HeldEscrow.WrongState.selector, IHeldEscrow.State.Frozen));
        esc.proposeRefund(id);
        vm.expectRevert(HeldEscrow.NotArbitrator.selector);
        esc.resolve(id, true);
        vm.stopPrank();
        vm.expectRevert(abi.encodeWithSelector(HeldEscrow.WrongState.selector, IHeldEscrow.State.Frozen));
        esc.settle(id);

        vm.expectEmit(address(esc));
        emit IHeldEscrow.Resolved(id, true);
        vm.expectEmit(address(esc));
        emit IHeldEscrow.Settled(id, true, 32e6, 1e6, 0);
        vm.prank(arbitrator);
        esc.resolve(id, true);
        assertEq(usdc.balanceOf(helper), 32e6);
        assertEq(usdc.balanceOf(feeRecipient), 1e6);
        assertEq(uint8(_state()), uint8(IHeldEscrow.State.Settled));
    }

    function test_secondObjection_arbitratorRefunds() public {
        _open();
        uint256 before = usdc.balanceOf(payer);
        vm.prank(settler);
        esc.proposeRelease(id, true);
        vm.prank(payer);
        esc.object(id);
        vm.prank(settler);
        esc.proposeRefund(id);
        vm.prank(helper);
        esc.object(id);
        vm.prank(arbitrator);
        esc.resolve(id, false);
        assertEq(usdc.balanceOf(payer), before + 33e6);
    }

    function test_resolve_onlyAfterTwoObjections() public {
        _open();
        vm.prank(arbitrator);
        vm.expectRevert(abi.encodeWithSelector(HeldEscrow.WrongState.selector, IHeldEscrow.State.Funded));
        esc.resolve(id, true);
        vm.prank(settler);
        esc.proposeRelease(id, true);
        vm.prank(payer);
        esc.object(id);
        vm.prank(arbitrator);
        vm.expectRevert(abi.encodeWithSelector(HeldEscrow.WrongState.selector, IHeldEscrow.State.Frozen));
        esc.resolve(id, true);
    }

    function test_object_rules() public {
        _open();
        // nothing proposed yet
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(HeldEscrow.WrongState.selector, IHeldEscrow.State.Funded));
        esc.object(id);
        vm.prank(settler);
        esc.proposeRelease(id, true);
        // not a party
        vm.prank(stranger);
        vm.expectRevert(HeldEscrow.NotParty.selector);
        esc.object(id);
        vm.prank(settler);
        vm.expectRevert(HeldEscrow.NotParty.selector);
        esc.object(id);
        // too late
        vm.warp(vm.getBlockTimestamp() + 120);
        vm.prank(payer);
        vm.expectRevert(HeldEscrow.CoolOffOver.selector);
        esc.object(id);
    }

    // ------------------------------------------------------------ wrong callers and states

    function test_wrongCallers() public {
        _open();
        vm.prank(stranger);
        vm.expectRevert(HeldEscrow.NotSettler.selector);
        esc.proposeRelease(id, true);
        vm.prank(payer);
        vm.expectRevert(HeldEscrow.NotSettler.selector);
        esc.proposeRefund(id);
        vm.prank(helper);
        vm.expectRevert(HeldEscrow.NotSettler.selector);
        esc.proposeRelease(id, true);
        vm.prank(settler);
        vm.expectRevert(HeldEscrow.NotArbitrator.selector);
        esc.resolve(id, true);
    }

    function test_proposeWhileProposed_reverts() public {
        _open();
        vm.startPrank(settler);
        esc.proposeRelease(id, true);
        vm.expectRevert(abi.encodeWithSelector(HeldEscrow.WrongState.selector, IHeldEscrow.State.ReleaseProposed));
        esc.proposeRelease(id, true);
        vm.expectRevert(abi.encodeWithSelector(HeldEscrow.WrongState.selector, IHeldEscrow.State.ReleaseProposed));
        esc.proposeRefund(id);
        vm.stopPrank();
    }

    function test_unknownTask() public {
        vm.expectRevert(abi.encodeWithSelector(HeldEscrow.WrongState.selector, IHeldEscrow.State.None));
        esc.settle(id);
        vm.prank(settler);
        vm.expectRevert(abi.encodeWithSelector(HeldEscrow.WrongState.selector, IHeldEscrow.State.None));
        esc.proposeRelease(id, true);
    }

    // ------------------------------------------------------------ associate

    function test_associate_noopOnPlainToken() public {
        esc.associate(); // MockUSDC has no associate(): must not revert
    }

    function test_associate_callsToken() public {
        AssociatingToken tok = new AssociatingToken();
        HeldEscrow e2 = new HeldEscrow(address(tok), settler, arbitrator, feeRecipient, COMMISSION, 120, 300);
        vm.prank(stranger);
        e2.associate();
        assertEq(tok.associateCalls(), 1);
    }
}
