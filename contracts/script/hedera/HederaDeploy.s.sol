// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {IHeldVault} from "../../src/interfaces/IHeldVault.sol";
import {HeldEscrow} from "../../src/HeldEscrow.sol";
import {HeldVaultHedera} from "../../src/HeldVaultHedera.sol";

/// Shared constants for Hedera testnet (shared/constants.json).
abstract contract HederaBase is Script {
    address constant USDC = 0x0000000000000000000000000000000000001549; // 0.0.5449, 6 dp
    address constant WHBAR = 0x0000000000000000000000000000000000003aD2; // WHBAR token 0.0.15058
    address constant ROUTER = 0x0000000000000000000000000000000000004b40; // SaucerSwap V1 RouterV3 0.0.19264

    uint256 constant COMMISSION = 1_000000;
    uint64 constant COOL_OFF = 120;
    uint64 constant COOL_OFF_UNCHECKED = 300;
    uint256 constant MAX_FEE = 10_000000;

    function _key(uint32 index) internal view returns (uint256) {
        return vm.deriveKey(vm.envString("DEMO_MNEMONIC"), index);
    }

    function _addr(uint32 index) internal view returns (address) {
        return vm.addr(_key(index));
    }

    function _phoneCaps() internal pure returns (IHeldVault.Caps memory) {
        return IHeldVault.Caps(150_000000, 250_000000, 250_000000); // per task, per day, per week: the same as on Sepolia
    }

    function _serverCaps() internal pure returns (IHeldVault.Caps memory) {
        return IHeldVault.Caps(50_000000, 100_000000, 100_000000);
    }

    function _boardCaps() internal pure returns (IHeldVault.Caps memory) {
        return IHeldVault.Caps(20_000000, 60_000000, 120_000000);
    }
}

/// Throwaway rehearsal: every role is key 12, cool-off 120 s.
/// forge script script/hedera/HederaDeploy.s.sol:DeployRehearsal --rpc-url hedera_testnet --broadcast --slow
contract DeployRehearsal is HederaBase {
    function run() external {
        uint256 pk = _key(12);
        address k12 = vm.addr(pk);
        vm.startBroadcast(pk);
        HeldEscrow esc = new HeldEscrow(USDC, k12, k12, k12, COMMISSION, COOL_OFF, COOL_OFF_UNCHECKED);
        HeldVaultHedera vault = new HeldVaultHedera(
            k12, k12, address(esc), USDC, _phoneCaps(), _serverCaps(), MAX_FEE, WHBAR, ROUTER
        );
        vm.stopBroadcast();
        console2.log("escrow", address(esc));
        console2.log("vault", address(vault));
    }
}

/// The real deployment: owner key 9, controller key 1, settler key 2, fee key 3, arbitrator key 4. Deployer key 12.
/// forge script script/hedera/HederaDeploy.s.sol:DeployHedera --rpc-url hedera_testnet --broadcast --slow
contract DeployHedera is HederaBase {
    function run() external {
        uint256 pk = _key(12);
        address owner = _addr(9);
        address controller = _addr(1);
        vm.startBroadcast(pk);
        HeldEscrow esc = new HeldEscrow(USDC, _addr(2), _addr(4), _addr(3), COMMISSION, COOL_OFF, COOL_OFF_UNCHECKED);
        HeldVaultHedera phone = new HeldVaultHedera(
            owner, controller, address(esc), USDC, _phoneCaps(), _serverCaps(), MAX_FEE, WHBAR, ROUTER
        );
        HeldVaultHedera board = new HeldVaultHedera(
            owner, controller, address(esc), USDC, _boardCaps(), _boardCaps(), MAX_FEE, WHBAR, ROUTER
        );
        vm.stopBroadcast();
        console2.log("escrow", address(esc));
        console2.log("phone", address(phone));
        console2.log("board", address(board));
    }
}

/// Redeploys only the two vaults, against the escrow that is already live (ESCROW in the environment).
/// Used after the P-256 check was changed for Hedera. Roles and caps are the same as DeployHedera.
/// ESCROW=0x… forge script script/hedera/HederaDeploy.s.sol:RedeployVaults --rpc-url hedera_testnet --broadcast --slow --legacy
contract RedeployVaults is HederaBase {
    function run() external {
        uint256 pk = _key(12);
        address owner = _addr(9);
        address controller = _addr(1);
        address esc = vm.envAddress("ESCROW");
        vm.startBroadcast(pk);
        HeldVaultHedera phone = new HeldVaultHedera(
            owner, controller, esc, USDC, _phoneCaps(), _serverCaps(), MAX_FEE, WHBAR, ROUTER
        );
        HeldVaultHedera board = new HeldVaultHedera(
            owner, controller, esc, USDC, _boardCaps(), _boardCaps(), MAX_FEE, WHBAR, ROUTER
        );
        vm.stopBroadcast();
        console2.log("phone", address(phone));
        console2.log("board", address(board));
    }
}

/// A vault for one new user, against the escrow that is already live (ESCROW in the environment).
/// In the product every user gets their own vault at setup. In the demo this is run by hand
/// (script/fresh-phone-vault.sh) so a run starts with nothing counted against the day's limits.
contract DeployPhoneVault is HederaBase {
    function run() external {
        uint256 pk = _key(12);
        vm.startBroadcast(pk);
        HeldVaultHedera phone = new HeldVaultHedera(
            _addr(9), _addr(1), vm.envAddress("ESCROW"), USDC, _phoneCaps(), _serverCaps(), MAX_FEE, WHBAR, ROUTER
        );
        vm.stopBroadcast();
        console2.log("phone", address(phone));
    }
}
