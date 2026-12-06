// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {HeldVaultBase} from "./HeldVaultBase.sol";
import {ISwapRouter02, IUniversalResolver} from "./interfaces/ISepoliaExternal.sol";

/// @title HeldVaultSepolia
/// @notice A user's HELD vault on Ethereum Sepolia. It holds USDC and WETH, resolves the helper's ENS name
/// on-chain through the Universal Resolver and pays only the address the name points to, and buys any USDC
/// shortfall with an exact-output Uniswap v3 swap capped by the caller's `maxIn`.
contract HeldVaultSepolia is HeldVaultBase {
    using SafeERC20 for IERC20;

    bytes4 private constant ADDR_SELECTOR = 0x3b3b57de; // addr(bytes32)

    address public immutable weth;
    address public immutable swapRouter02;
    uint24 public immutable poolFee;
    address public immutable universalResolver;

    constructor(
        address owner_,
        address controller_,
        address escrow_,
        address usdc_,
        Caps memory phoneCaps,
        Caps memory serverCaps,
        uint256 maxFee_,
        address weth_,
        address swapRouter02_,
        uint24 poolFee_,
        address universalResolver_
    ) HeldVaultBase(owner_, controller_, escrow_, usdc_, phoneCaps, serverCaps, maxFee_) {
        require(weth_ != address(0) && swapRouter02_ != address(0) && universalResolver_ != address(0));
        weth = weth_;
        swapRouter02 = swapRouter02_;
        poolFee = poolFee_;
        universalResolver = universalResolver_;
    }

    /// @notice The address `dnsName` resolves to on this chain (coin type 60), or zero if it does not resolve.
    function resolveHelper(bytes calldata dnsName) public view returns (address) {
        bytes32 node = _namehash(dnsName, 0);
        try IUniversalResolver(universalResolver).resolve(dnsName, abi.encodeWithSelector(ADDR_SELECTOR, node))
        returns (bytes memory result, address) {
            if (result.length != 32) return address(0);
            return abi.decode(result, (address));
        } catch {
            return address(0);
        }
    }

    /// @dev Pays only the address the helper's ENS name resolves to.
    function _helperAddress(TaskRequest calldata t) internal view override returns (address) {
        address resolved = resolveHelper(t.helperName);
        if (resolved == address(0) || resolved != t.helper) revert HelperMismatch();
        return resolved;
    }

    /// @dev Exact-output WETH -> USDC on the configured Uniswap v3 pool.
    function _buyShortfall(uint256 shortfall, uint256 maxIn) internal override returns (uint256 spentIn) {
        IERC20 w = IERC20(weth);
        w.forceApprove(swapRouter02, maxIn);
        try ISwapRouter02(swapRouter02).exactOutputSingle(
            ISwapRouter02.ExactOutputSingleParams({
                tokenIn: weth,
                tokenOut: this.usdc(),
                fee: poolFee,
                recipient: address(this),
                amountOut: shortfall,
                amountInMaximum: maxIn,
                sqrtPriceLimitX96: 0
            })
        ) returns (uint256 amountIn) {
            spentIn = amountIn;
        } catch (bytes memory reason) {
            // With enough WETH on hand, the only way the swap fails is that it needs more than maxIn.
            if (w.balanceOf(address(this)) >= maxIn) revert PriceAboveLimit();
            assembly ("memory-safe") {
                revert(add(reason, 0x20), mload(reason))
            }
        }
        w.forceApprove(swapRouter02, 0);
        if (spentIn > maxIn) revert PriceAboveLimit();
    }

    /// @dev ENS namehash of a DNS-encoded name, starting at `offset`.
    function _namehash(bytes calldata dns, uint256 offset) private pure returns (bytes32) {
        if (offset >= dns.length) revert HelperMismatch();
        uint256 len = uint8(dns[offset]);
        if (len == 0) return bytes32(0);
        uint256 end = offset + 1 + len;
        if (end > dns.length) revert HelperMismatch();
        bytes32 parent = _namehash(dns, end);
        return keccak256(abi.encodePacked(parent, keccak256(dns[offset + 1:end])));
    }
}
