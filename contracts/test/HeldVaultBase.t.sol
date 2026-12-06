// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {IHeldVault} from "../src/interfaces/IHeldVault.sol";
import {MockUSDC, MockEscrow, MockVault} from "./mocks/Mocks.sol";

contract HeldVaultBaseTest is Test {
    uint256 constant N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551;
    uint256 constant PHONE_PK = 0xA11CE5EC7E7;

    address owner = makeAddr("owner");
    address controller = makeAddr("controller");
    address helper = makeAddr("helper");

    MockUSDC usdc;
    MockEscrow esc;
    MockVault vault;
    bytes32 qx;
    bytes32 qy;

    // Sepolia demo caps
    IHeldVault.Caps phone = IHeldVault.Caps(150e6, 250e6, 250e6);
    IHeldVault.Caps server = IHeldVault.Caps(50e6, 100e6, 100e6);

    function setUp() public {
        vm.warp(1_765_000_000);
        usdc = new MockUSDC();
        esc = new MockEscrow(usdc);
        vault = new MockVault(owner, controller, address(esc), address(usdc), phone, server, 10e6);
        (uint256 x, uint256 y) = vm.publicKeyP256(PHONE_PK);
        (qx, qy) = (bytes32(x), bytes32(y));
        vm.prank(owner);
        vault.setApprovalKey(qx, qy);
    }

    function _req(bytes32 id, uint256 amount, uint256 fee) internal view returns (IHeldVault.TaskRequest memory) {
        return IHeldVault.TaskRequest({
            taskId: id,
            helperName: hex"046d6972610768656c646170700365746800", // mira.heldapp.eth
            helper: helper,
            amount: amount,
            fee: fee,
            deadline: uint64(vm.getBlockTimestamp() + 1 days),
            maxIn: type(uint256).max
        });
    }

    function _sign(IHeldVault.TaskRequest memory t) internal view returns (bytes memory) {
        bytes32 d = vault.approvalDigest(t);
        (bytes32 r, bytes32 s) = vm.signP256(PHONE_PK, d);
        if (uint256(s) > N / 2) s = bytes32(N - uint256(s));
        return abi.encodePacked(r, s);
    }

    function _fund(IHeldVault.TaskRequest memory t, bytes memory approval) internal {
        vm.prank(controller);
        vault.fundTask(t, approval);
    }

    // ------------------------------------------------------------ digest

    function test_digestMatchesSpecLayout() public view {
        IHeldVault.TaskRequest memory t = _req(keccak256("t1"), 30e6, 2e6);
        bytes memory m = abi.encode(
            address(vault),
            block.chainid,
            uint256(0),
            uint256(1),
            t.taskId,
            sha256(t.helperName),
            t.helper,
            t.amount,
            t.fee,
            uint256(t.deadline),
            t.maxIn
        );
        assertEq(m.length, 352);
        assertEq(vault.approvalDigest(t), sha256(m));
    }

    // ------------------------------------------------------------ tiers

    function test_phoneTier_opensTaskAndBumpsNonce() public {
        usdc.mint(address(vault), 200e6);
        IHeldVault.TaskRequest memory t = _req(keccak256("t1"), 120e6, 5e6);
        bytes memory sig = _sign(t);
        vm.expectEmit(true, true, false, true, address(vault));
        emit IHeldVault.TaskFunded(t.taskId, helper, 120e6, 5e6, 1, 0, 0);
        _fund(t, sig);
        assertEq(vault.approvalNonce(), 1);
        assertEq(esc.lastTaskId(), t.taskId);
        assertEq(esc.lastHelper(), helper);
        assertEq(esc.lastAmount(), 120e6);
        assertEq(esc.lastFee(), 5e6);
        assertEq(esc.lastPayer(), address(vault));
        assertEq(esc.lastHelperName(), t.helperName);
        assertEq(usdc.balanceOf(address(esc)), 125e6);
        (uint256 d, uint256 w, uint256 sd, uint256 sw) = vault.spent();
        assertEq(d, 125e6);
        assertEq(w, 125e6);
        assertEq(sd, 0);
        assertEq(sw, 0);
    }

    function test_serverTier_opensTask() public {
        usdc.mint(address(vault), 100e6);
        IHeldVault.TaskRequest memory t = _req(keccak256("t1"), 40e6, 2e6);
        vm.expectEmit(true, true, false, true, address(vault));
        emit IHeldVault.TaskFunded(t.taskId, helper, 40e6, 2e6, 2, 0, 0);
        _fund(t, "");
        assertEq(vault.approvalNonce(), 0);
        (uint256 d, uint256 w, uint256 sd, uint256 sw) = vault.spent();
        assertEq(d, 42e6);
        assertEq(w, 42e6);
        assertEq(sd, 42e6);
        assertEq(sw, 42e6);
    }

    // ------------------------------------------------------------ approval failures

    function test_badApproval_wrongSigner() public {
        usdc.mint(address(vault), 200e6);
        IHeldVault.TaskRequest memory t = _req(keccak256("t1"), 30e6, 2e6);
        bytes32 d = vault.approvalDigest(t);
        (bytes32 r, bytes32 s) = vm.signP256(0xBADBAD, d);
        if (uint256(s) > N / 2) s = bytes32(N - uint256(s));
        vm.prank(controller);
        vm.expectRevert(IHeldVault.BadApproval.selector);
        vault.fundTask(t, abi.encodePacked(r, s));
    }

    function test_badApproval_tamperedRequest() public {
        usdc.mint(address(vault), 200e6);
        IHeldVault.TaskRequest memory t = _req(keccak256("t1"), 30e6, 2e6);
        bytes memory sig = _sign(t);
        t.amount = 31e6;
        vm.prank(controller);
        vm.expectRevert(IHeldVault.BadApproval.selector);
        vault.fundTask(t, sig);
    }

    function test_badApproval_highS() public {
        usdc.mint(address(vault), 200e6);
        IHeldVault.TaskRequest memory t = _req(keccak256("t1"), 30e6, 2e6);
        bytes32 d = vault.approvalDigest(t);
        (bytes32 r, bytes32 s) = vm.signP256(PHONE_PK, d);
        if (uint256(s) <= N / 2) s = bytes32(N - uint256(s)); // force high s
        vm.prank(controller);
        vm.expectRevert(IHeldVault.BadApproval.selector);
        vault.fundTask(t, abi.encodePacked(r, s));
    }

    function test_badApproval_wrongLength() public {
        IHeldVault.TaskRequest memory t = _req(keccak256("t1"), 30e6, 2e6);
        vm.prank(controller);
        vm.expectRevert(IHeldVault.BadApproval.selector);
        vault.fundTask(t, new bytes(63));
    }

    function test_badApproval_noKeySet() public {
        MockVault v2 = new MockVault(owner, controller, address(esc), address(usdc), phone, server, 10e6);
        IHeldVault.TaskRequest memory t = _req(keccak256("t1"), 30e6, 2e6);
        vm.prank(controller);
        vm.expectRevert(IHeldVault.BadApproval.selector);
        v2.fundTask(t, new bytes(64));
    }

    function test_replay_rejectedAfterNonceBump() public {
        usdc.mint(address(vault), 200e6);
        IHeldVault.TaskRequest memory t = _req(keccak256("t1"), 30e6, 2e6);
        bytes memory sig = _sign(t);
        _fund(t, sig);
        t.taskId = keccak256("t2"); // even a fresh id cannot reuse the old signature
        vm.prank(controller);
        vm.expectRevert(IHeldVault.BadApproval.selector);
        vault.fundTask(t, sig);
        t.taskId = keccak256("t1"); // nor the same request again
        vm.prank(controller);
        vm.expectRevert(IHeldVault.BadApproval.selector);
        vault.fundTask(t, sig);
    }

    // ------------------------------------------------------------ access, pause

    function test_onlyController() public {
        IHeldVault.TaskRequest memory t = _req(keccak256("t1"), 30e6, 2e6);
        vm.expectRevert(IHeldVault.NotController.selector);
        vault.fundTask(t, "");
        vm.prank(owner);
        vm.expectRevert(IHeldVault.NotController.selector);
        vault.fundTask(t, "");
    }

    function test_ownerOnlySetters() public {
        vm.startPrank(controller);
        vm.expectRevert(IHeldVault.NotOwner.selector);
        vault.setApprovalKey(bytes32(0), bytes32(0));
        vm.expectRevert(IHeldVault.NotOwner.selector);
        vault.setPaused(true);
        vm.expectRevert(IHeldVault.NotOwner.selector);
        vault.objectTo(bytes32(0));
        vm.expectRevert(IHeldVault.NotOwner.selector);
        vault.withdraw(address(usdc), controller, 1);
        vm.stopPrank();
    }

    function test_pause() public {
        usdc.mint(address(vault), 100e6);
        vm.prank(owner);
        vm.expectEmit(address(vault));
        emit IHeldVault.PausedSet(true);
        vault.setPaused(true);
        IHeldVault.TaskRequest memory t = _req(keccak256("t1"), 30e6, 2e6);
        vm.prank(controller);
        vm.expectRevert(IHeldVault.IsPaused.selector);
        vault.fundTask(t, "");
        vm.prank(owner);
        vault.setPaused(false);
        _fund(t, "");
    }

    function test_setApprovalKey_event() public {
        vm.prank(owner);
        vm.expectEmit(address(vault));
        emit IHeldVault.ApprovalKeySet(bytes32(uint256(1)), bytes32(uint256(2)));
        vault.setApprovalKey(bytes32(uint256(1)), bytes32(uint256(2)));
        (bytes32 x, bytes32 y) = vault.approvalKey();
        assertEq(x, bytes32(uint256(1)));
        assertEq(y, bytes32(uint256(2)));
    }

    function test_objectToAndWithdraw() public {
        vm.prank(owner);
        vault.objectTo(keccak256("t9"));
        assertEq(esc.lastObjected(), keccak256("t9"));
        usdc.mint(address(vault), 5e6);
        vm.prank(owner);
        vault.withdraw(address(usdc), owner, 5e6);
        assertEq(usdc.balanceOf(owner), 5e6);
    }

    // ------------------------------------------------------------ caps

    function test_feeTooHigh() public {
        usdc.mint(address(vault), 100e6);
        IHeldVault.TaskRequest memory t = _req(keccak256("t1"), 10e6, 10e6 + 1);
        vm.prank(controller);
        vm.expectRevert(IHeldVault.FeeTooHigh.selector);
        vault.fundTask(t, "");
        t.fee = 10e6; // exactly the max is fine
        _fund(t, "");
    }

    function test_server_perTask() public {
        usdc.mint(address(vault), 100e6);
        IHeldVault.TaskRequest memory t = _req(keccak256("t1"), 45e6, 5e6 + 1);
        vm.prank(controller);
        vm.expectRevert(abi.encodeWithSelector(IHeldVault.OverCap.selector, uint8(1)));
        vault.fundTask(t, "");
        t.fee = 5e6; // exactly 50 is fine
        _fund(t, "");
    }

    function test_server_perDay_thenNextDay() public {
        usdc.mint(address(vault), 500e6);
        _fund(_req(keccak256("a"), 45e6, 5e6), "");
        _fund(_req(keccak256("b"), 45e6, 5e6), "");
        vm.prank(controller);
        vm.expectRevert(abi.encodeWithSelector(IHeldVault.OverCap.selector, uint8(2)));
        vault.fundTask(_req(keccak256("c"), 1e6, 1e6), "");
        // the server's daily cap equals its weekly cap here, so after a day the week still binds
        vm.warp(vm.getBlockTimestamp() + 1 days);
        vm.prank(controller);
        vm.expectRevert();
        vault.fundTask(_req(keccak256("c"), 1e6, 1e6), "");
    }

    function test_server_perWeek_thenNextWeek() public {
        MockVault v = new MockVault(
            owner, controller, address(esc), address(usdc), phone, IHeldVault.Caps(50e6, 100e6, 150e6), 10e6
        );
        usdc.mint(address(v), 500e6);
        vm.startPrank(controller);
        v.fundTask(_req(keccak256("a"), 45e6, 5e6), "");
        v.fundTask(_req(keccak256("b"), 45e6, 5e6), "");
        vm.warp(vm.getBlockTimestamp() + 1 days);
        v.fundTask(_req(keccak256("c"), 45e6, 5e6), "");
        // server day is fresh (50 used) but the server week is full at 150
        vm.expectRevert(abi.encodeWithSelector(IHeldVault.OverCap.selector, uint8(3)));
        v.fundTask(_req(keccak256("d"), 1e6, 1e6), "");
        vm.warp(vm.getBlockTimestamp() + 7 days);
        v.fundTask(_req(keccak256("d"), 1e6, 1e6), "");
        vm.stopPrank();
    }

    function test_phone_perTask() public {
        usdc.mint(address(vault), 500e6);
        IHeldVault.TaskRequest memory t = _req(keccak256("t1"), 141e6, 10e6); // 151 > 150
        bytes memory sig = _sign(t);
        vm.prank(controller);
        vm.expectRevert(abi.encodeWithSelector(IHeldVault.OverCap.selector, uint8(1)));
        vault.fundTask(t, sig);
    }

    function test_phone_perDay() public {
        MockVault v = new MockVault(
            owner, controller, address(esc), address(usdc), IHeldVault.Caps(150e6, 200e6, 300e6), server, 10e6
        );
        vm.prank(owner);
        v.setApprovalKey(qx, qy);
        usdc.mint(address(v), 1000e6);
        vault = v; // so _sign uses this vault
        IHeldVault.TaskRequest memory t = _req(keccak256("a"), 140e6, 10e6);
        _fund(t, _sign(t));
        t = _req(keccak256("b"), 50e6, 1e6); // 150 + 51 > 200
        bytes memory sig = _sign(t);
        vm.prank(controller);
        vm.expectRevert(abi.encodeWithSelector(IHeldVault.OverCap.selector, uint8(2)));
        v.fundTask(t, sig);
        vm.warp(vm.getBlockTimestamp() + 1 days);
        _fund(t, _sign(t));
    }

    function test_phone_perWeek() public {
        usdc.mint(address(vault), 1000e6);
        IHeldVault.TaskRequest memory t = _req(keccak256("a"), 140e6, 10e6);
        _fund(t, _sign(t));
        t = _req(keccak256("b"), 90e6, 10e6); // 250 total, exactly at the cap
        _fund(t, _sign(t));
        vm.warp(vm.getBlockTimestamp() + 1 days); // new day, same week (unless the week rolls)
        if (vm.getBlockTimestamp() / 7 days == (vm.getBlockTimestamp() - 1 days) / 7 days) {
            t = _req(keccak256("c"), 1e6, 1e6);
            bytes memory sig = _sign(t);
            vm.prank(controller);
            vm.expectRevert(abi.encodeWithSelector(IHeldVault.OverCap.selector, uint8(3)));
            vault.fundTask(t, sig);
        }
    }

    function test_server_alsoBoundByPhoneDay() public {
        // phone day 250: spend 210 with the phone, then the server's 50 would exceed it
        usdc.mint(address(vault), 1000e6);
        IHeldVault.TaskRequest memory t = _req(keccak256("a"), 140e6, 10e6);
        _fund(t, _sign(t));
        t = _req(keccak256("b"), 55e6, 5e6);
        _fund(t, _sign(t));
        vm.prank(controller);
        vm.expectRevert(abi.encodeWithSelector(IHeldVault.OverCap.selector, uint8(2)));
        vault.fundTask(_req(keccak256("c"), 40e6, 1e6), ""); // 210 + 41 > 250
        _fund(_req(keccak256("c"), 39e6, 1e6), ""); // exactly 250
    }

    function test_overCapDoesNotCount() public {
        usdc.mint(address(vault), 100e6);
        vm.prank(controller);
        vm.expectRevert(abi.encodeWithSelector(IHeldVault.OverCap.selector, uint8(1)));
        vault.fundTask(_req(keccak256("a"), 60e6, 1e6), "");
        (uint256 d,,,) = vault.spent();
        assertEq(d, 0);
    }

    // ------------------------------------------------------------ helper, shortfall

    function test_zeroHelperReverts() public {
        usdc.mint(address(vault), 100e6);
        vault.setHelperOverride(address(0));
        vm.prank(controller);
        vm.expectRevert(IHeldVault.HelperMismatch.selector);
        vault.fundTask(_req(keccak256("a"), 10e6, 1e6), "");
    }

    function test_resolvedHelperIsPaid() public {
        usdc.mint(address(vault), 100e6);
        address other = makeAddr("resolved");
        vault.setHelperOverride(other);
        _fund(_req(keccak256("a"), 10e6, 1e6), "");
        assertEq(esc.lastHelper(), other);
    }

    function test_shortfall_callsHookWithExactShortfall() public {
        usdc.mint(address(vault), 12_345_678);
        IHeldVault.TaskRequest memory t = _req(keccak256("a"), 40e6, 3e6);
        t.maxIn = 1e18;
        vault.setPrice(1000);
        uint256 shortfall = 43e6 - 12_345_678;
        vm.expectEmit(true, true, false, true, address(vault));
        emit IHeldVault.TaskFunded(t.taskId, helper, 40e6, 3e6, 2, shortfall, shortfall * 1000);
        _fund(t, "");
        assertEq(vault.lastShortfall(), shortfall);
        assertEq(vault.lastMaxIn(), 1e18);
        assertEq(usdc.balanceOf(address(vault)), 0);
        assertEq(usdc.balanceOf(address(esc)), 43e6);
    }

    function test_noShortfall_hookNotCalled() public {
        usdc.mint(address(vault), 43e6);
        _fund(_req(keccak256("a"), 40e6, 3e6), "");
        assertEq(vault.lastShortfall(), 0);
    }

    function test_shortfall_priceAboveLimit() public {
        IHeldVault.TaskRequest memory t = _req(keccak256("a"), 40e6, 3e6);
        t.maxIn = 43e6 * 1000 - 1;
        vault.setPrice(1000);
        vm.prank(controller);
        vm.expectRevert(IHeldVault.PriceAboveLimit.selector);
        vault.fundTask(t, "");
    }

    function test_capsView() public view {
        (IHeldVault.Caps memory p, IHeldVault.Caps memory s, uint256 maxFee) = vault.caps();
        assertEq(p.perTask, 150e6);
        assertEq(p.perDay, 250e6);
        assertEq(s.perWeek, 100e6);
        assertEq(maxFee, 10e6);
        assertEq(vault.owner(), owner);
        assertEq(vault.controller(), controller);
        assertEq(vault.escrow(), address(esc));
        assertEq(vault.usdc(), address(usdc));
    }
}
