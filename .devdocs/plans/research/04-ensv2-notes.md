# 04 — ENSv2 on Sepolia: what the ENS prize needs

Read from docs.ens.domains on 6 December 2026 (the ENSv2 overview, deployments, app-developer guide, subnames, ETH Registrar, Permissioned Resolver and readiness pages, and ENSIP-25, 26, 28 and 31). Nothing here was tested on-chain. Anything not read from a page is marked **[inferred]**.

## Verdict

**Sepolia runs ENSv2 only.** The deployments page calls the old Sepolia contracts "Legacy" and says they "still exist on Sepolia but are no longer in use". A name registered on Sepolia today is an ENSv2 name, which is what the prize track asks for. There is no v1 fallback worth planning for.

## Addresses on Sepolia (from the official deployments page, not checked on-chain)

| Contract | Address | Used for |
|---|---|---|
| ETHRegistrar | `0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3` | Register the parent `.eth` name |
| ETHRegistry | `0xd4ebcbbdf463c9c45784603db0ddd499bc44a8b4` | Holds `.eth` names |
| MockUSDC | `0x240b0316df57887dbbe58b586508b19e633a14aa` | Pays for registration. `mint(address,uint256)` has no access control. |
| VerifiableFactory | `0xda70306c98e97ece36f997a21368e53298572991` | Deploys our resolver |
| PermissionedResolverImpl | `0x115eb53f0c60696633855f90b138178fb40b2b2c` | The resolver implementation our proxy points to |
| Universal Resolver (proxy) | `0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe` | Resolution. Same address on Mainnet. The docs say not to hard-code it in apps; libraries know it. |
| UserRegistryImpl | `0x0822d199699f0a9d378617817a1439663234a126` | Only needed if helpers own their subnames as tokens |

## Registering the parent name

1. Mint MockUSDC to the deployer and approve the ETHRegistrar.
2. Deploy a Permissioned Resolver through the VerifiableFactory. The ENS CLI has `ens resolver deploy` for this.
3. `makeCommitment(label, owner, secret, subregistry, resolver, duration, referrer)`, then `commit(commitment)`.
4. Wait at least 60 seconds.
5. `register(label, owner, secret, subregistry, resolver, duration, paymentToken, referrer)`.

A name of five or more characters costs $8 a year in MockUSDC. Allow about ten minutes for the whole registration, including the wait.

The ENS CLI (`npx "https://pkg.pr.new/ensdomains/ens-cli/@ensdomains/cli@main"`, `--chain sepolia`) builds each of these calls and prints unsigned calldata as JSON (`{to, data, value}`). It does not sign. We send the calldata with `cast send`. The CLI is an experimental preview.

## Subnames: use resolver records

The subnames page gives two routes.

- **Records on the parent's resolver (chosen).** Set our Permissioned Resolver on the parent, then write records for full names such as `mira.<parent>.eth`. The Universal Resolver finds the parent's resolver and passes it the full name (ENSIP-10 wildcard). No subregistry and no token per subname. Each helper costs one `multicall`.
- **Owned tokens.** Deploy a UserRegistry, attach it with `setSubregistry()`, and register each label. Each helper then owns their subname. This is closer to how real helpers would hold their names, and costs more time. Do it only if the first route is finished early.

Setters take the **DNS-encoded name** as bytes, not a namehash:

```
setAddress(bytes name, uint256 coinType, bytes addressBytes)   // coinType 60 for ETH
setText(bytes name, string key, string value)
setData(bytes name, string key, bytes value)                    // ENSIP-24 data records
multicall(bytes[] calls)
```

## The records each name carries

| Record | Kind | Standard | Value for a helper |
|---|---|---|---|
| Address, coin type 60 | address | ENSIP-1 | The payout address |
| `agent-context` | text | ENSIP-26 | Free-form description: task types, area served, hours, lowest fee |
| `agent-endpoint[a2a]` | text | ENSIP-26 | The helper agent's bid endpoint. Must be a URL. Other allowed protocols are `mcp` and `web`. |
| `agent-endpoint[web]` | text | ENSIP-26 | The helper's public page on the live board |
| `payment-preference` | data (bytes) | ENSIP-31 | USDC on Sepolia as an ERC-7930 interoperable address |
| `held.record` | text | ours | Track record, written back after each settlement |

**The payment preference value.** ENSIP-31's example for USDC on Ethereum is `0x00010000010114a0b8...eb48`: version `0001`, chain type `0000`, chain reference length `01`, chain reference `01`, address length `14`, then the 20-byte address. For Sepolia (chain id 11155111, which is `0xaa36a7`) the same layout gives `0x0001000003aa36a714` followed by the token's 20-byte address **[inferred from the example; check against ERC-7930 before writing it]**.

**ENSIP-25** (`agent-registration[<registry>][<agentId>]`) links a name to an ERC-8004 registry entry. We have no ERC-8004 entry, so we skip it. **ENSIP-28** (name-owned accounts) lets a name list extra accounts with signed consent. HELD's agent name could list the user's governed account this way. Only if time allows.

## Letting HELD write one record and nothing else

The Permissioned Resolver has role-based access per record key. `grantSetterRoles(setter, account)` takes the calldata of a setter call and grants the account the right to make that kind of call. Granting with a `setText` call for the key `held.record` lets HELD's marketplace key update track records and nothing else. A call for any other key reverts with `EACUnauthorizedAccountRoles`. The grant covers every name served by that resolver instance.

This is worth showing: it is the same idea as HELD's wallet key, applied to names.

## Listing the helpers at runtime

The docs give no on-chain way to list a parent's subnames. The plan: the parent name carries a text record `held.helpers` holding the helper labels, and the marketplace reads it on every task. No address or endpoint is in code or config, only the parent name. **[our design, not from the docs]**

## Reading from code

- **Worker (viem).** `getEnsAddress`, `getEnsText` and `getEnsResolver` work unchanged. viem must be 2.35.0 or later. Readiness check: `ur.integration-tests.eth` must resolve to `0x2222222222222222222222222222222222222222`.
- **Data records.** The app guide shows no viem helper for `data(bytes32,string)`. Call the Universal Resolver's `resolve(name, data)` with the encoded `data` call **[inferred]**.
- **From a contract.** The Permissioned Resolver has no plain getters. Resolution goes through the Universal Resolver's `resolve(bytes name, bytes data)`. Calling that from our funding contract should work for names whose records are on-chain **[inferred; time-box to 15 minutes, and fall back to resolving in the Worker and passing the address in]**.
- **Swift.** No Swift library is listed. The app shows names and records it gets from the Worker.

## Not checked

- Any of the calls above on-chain.
- Whether the Universal Resolver can be called from a contract without a CCIP-Read revert for our names.
- Exact ERC-7930 encoding for Sepolia.
- Whether `ens resolver deploy` works against the current Sepolia deployment.
