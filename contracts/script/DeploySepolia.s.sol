// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {HeldEscrow} from "../src/HeldEscrow.sol";
import {HeldVaultSepolia} from "../src/HeldVaultSepolia.sol";
import {IHeldVault} from "../src/interfaces/IHeldVault.sol";

/// @notice Deploys one HeldEscrow and two HeldVaultSepolia (phone, board) and funds the vaults.
/// Every value comes from the environment; script/deploy-sepolia.sh fills it from shared/constants.json.
contract DeploySepolia is Script {
    function _caps(string memory prefix) internal view returns (IHeldVault.Caps memory) {
        return IHeldVault.Caps(
            vm.envUint(string.concat(prefix, "_PER_TASK")),
            vm.envUint(string.concat(prefix, "_PER_DAY")),
            vm.envUint(string.concat(prefix, "_PER_WEEK"))
        );
    }

    function run() external {
        uint256 pk = vm.deriveKey(vm.envString("DEMO_MNEMONIC"), uint32(vm.envUint("DEPLOYER_INDEX")));
        address usdc = vm.envAddress("USDC");
        address weth = vm.envAddress("WETH");

        vm.startBroadcast(pk);
        HeldEscrow esc = new HeldEscrow(
            usdc,
            vm.envAddress("SETTLER"),
            vm.envAddress("ARBITRATOR"),
            vm.envAddress("FEE_RECIPIENT"),
            vm.envUint("COMMISSION"),
            uint64(vm.envUint("COOL_OFF_CHECKED")),
            uint64(vm.envUint("COOL_OFF_UNCHECKED"))
        );
        HeldVaultSepolia phone = _vault(address(esc), usdc, weth, "PHONE");
        HeldVaultSepolia board = _vault(address(esc), usdc, weth, "BOARD");

        IERC20(usdc).transfer(address(phone), vm.envUint("PHONE_FUND_USDC"));
        IERC20(weth).transfer(address(phone), vm.envUint("PHONE_FUND_WETH"));
        IERC20(usdc).transfer(address(board), vm.envUint("BOARD_FUND_USDC"));
        IERC20(weth).transfer(address(board), vm.envUint("BOARD_FUND_WETH"));
        vm.stopBroadcast();

        console2.log("escrow", address(esc));
        console2.log("phone", address(phone));
        console2.log("board", address(board));
    }

    function _vault(address esc, address usdc, address weth, string memory which) internal returns (HeldVaultSepolia) {
        return new HeldVaultSepolia(
            vm.envAddress("OWNER"),
            vm.envAddress("CONTROLLER"),
            esc,
            usdc,
            _caps(string.concat(which, "_PHONE")),
            _caps(string.concat(which, "_SERVER")),
            vm.envUint("MAX_FEE"),
            weth,
            vm.envAddress("SWAP_ROUTER"),
            uint24(vm.envUint("POOL_FEE")),
            vm.envAddress("UNIVERSAL_RESOLVER")
        );
    }
}
