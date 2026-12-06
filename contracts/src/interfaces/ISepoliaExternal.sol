// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @notice Uniswap SwapRouter02 (no deadline field in its structs).
interface ISwapRouter02 {
    struct ExactOutputSingleParams {
        address tokenIn;
        address tokenOut;
        uint24 fee;
        address recipient;
        uint256 amountOut;
        uint256 amountInMaximum;
        uint160 sqrtPriceLimitX96;
    }

    function exactOutputSingle(ExactOutputSingleParams calldata params) external payable returns (uint256 amountIn);
}

/// @notice ENS Universal Resolver (ENSv2 on Sepolia).
interface IUniversalResolver {
    function resolve(bytes calldata name, bytes calldata data) external view returns (bytes memory, address);
}

interface IWETH9 {
    function deposit() external payable;
    function withdraw(uint256) external;
}
