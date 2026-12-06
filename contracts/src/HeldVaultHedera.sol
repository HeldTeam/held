// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {P256} from "@openzeppelin/contracts/utils/cryptography/P256.sol";
import {HeldVaultBase} from "./HeldVaultBase.sol";

/// @notice SaucerSwap V1 router (Uniswap V2 style), the two calls the vault uses.
interface ISaucerSwapV1Router {
    function getAmountsIn(uint256 amountOut, address[] calldata path) external view returns (uint256[] memory amounts);
    function swapETHForExactTokens(uint256 amountOut, address[] calldata path, address to, uint256 deadline)
        external
        payable
        returns (uint256[] memory amounts);
}

/// @notice HIP-719 token association, called by the account itself on the token's address.
interface IHRC719 {
    function associate() external returns (int64 responseCode);
}

/// @title HeldVaultHedera
/// @notice A user's spending vault on Hedera. Holds USDC (a Token Service token behind an ERC-20 face)
/// and HBAR. A USDC shortfall is bought on SaucerSwap V1 with HBAR, for exactly the amount missing.
/// @dev Every HBAR amount inside this contract (`maxIn`, `msg.value`, balances, `spentIn`) is in
/// TINYBAR, 8 decimals. The JSON-RPC relay uses 18 decimals for a transaction's value.
contract HeldVaultHedera is HeldVaultBase {
    address public immutable whbarToken;
    ISaucerSwapV1Router public immutable router;
    address private immutable _token; // the same USDC as the base's usdc()
    bool public isSetUp;

    /// @notice The owner took HBAR out of the vault (tinybar).
    event HbarWithdrawn(address indexed to, uint256 tinybar);

    /// @notice The vault holds less HBAR than the swap needs.
    error NotEnoughHbar(uint256 have, uint256 need);
    /// @notice The router delivered less USDC than the shortfall.
    error SwapShort();

    constructor(
        address owner_,
        address controller_,
        address escrow_,
        address usdc_,
        Caps memory phoneCaps,
        Caps memory serverCaps,
        uint256 maxFee_,
        address whbarToken_,
        address saucerV1Router_
    ) HeldVaultBase(owner_, controller_, escrow_, usdc_, phoneCaps, serverCaps, maxFee_) {
        require(whbarToken_ != address(0) && saucerV1Router_ != address(0));
        whbarToken = whbarToken_;
        router = ISaucerSwapV1Router(saucerV1Router_);
        _token = usdc_;
    }

    /// @notice Associates the vault with USDC on the Token Service. Anyone, once. The result is
    /// ignored: contracts deployed through the relay already accept any token.
    function setup() external {
        require(!isSetUp, "set up");
        isSetUp = true;
        try IHRC719(_token).associate() returns (int64) {} catch {}
    }

    /// @notice The router refunds unused HBAR here; the owner funds the vault with an EVM transaction.
    receive() external payable {}

    /// @notice The owner takes HBAR out of the vault. `tinybar` has 8 decimals.
    function withdrawHbar(address payable to, uint256 tinybar) external onlyOwner {
        (bool ok,) = to.call{value: tinybar}("");
        require(ok, "send failed");
        emit HbarWithdrawn(to, tinybar);
    }

    /// @notice The HBAR (tinybar) needed right now to buy `usdcOut`; what the runtime quotes.
    function quote(uint256 usdcOut) external view returns (uint256 tinybar) {
        return router.getAmountsIn(usdcOut, _path())[0];
    }

    // ---------------------------------------------------------------- hooks

    /// @dev On Hedera the runtime resolves the helper's name and passes the address.
    function _helperAddress(TaskRequest calldata t) internal pure override returns (address) {
        return t.helper;
    }

    /// @dev Buys exactly `shortfall` USDC with at most `maxIn` tinybar. Unused HBAR comes back via receive().
    function _buyShortfall(uint256 shortfall, uint256 maxIn) internal override returns (uint256 spentIn) {
        address[] memory path = _path();
        spentIn = router.getAmountsIn(shortfall, path)[0];
        if (spentIn > maxIn) revert PriceAboveLimit();

        // Send maxIn as the spec says; if the vault holds less, send what it has as long as it covers the quote.
        uint256 value = maxIn;
        uint256 have = address(this).balance;
        if (value > have) value = have;
        if (value < spentIn) revert NotEnoughHbar(have, spentIn);

        IERC20 token = IERC20(_token);
        uint256 before = token.balanceOf(address(this));
        router.swapETHForExactTokens{value: value}(shortfall, path, address(this), block.timestamp + 300);
        if (token.balanceOf(address(this)) < before + shortfall) revert SwapShort();
    }

    /// @dev Hedera has no P-256 precompile, and a call to that address (0x100) uses up all the gas it
    /// is given, so the usual "try the precompile, then fall back" never reaches the fallback.
    /// The check here is done in Solidity only.
    function _verifyP256(bytes32 h, bytes32 r, bytes32 s, bytes32 qx, bytes32 qy) internal view override returns (bool) {
        return P256.verifySolidity(h, r, s, qx, qy);
    }

    function _path() internal view returns (address[] memory path) {
        path = new address[](2);
        path[0] = whbarToken;
        path[1] = _token;
    }
}
