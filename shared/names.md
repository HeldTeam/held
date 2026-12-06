# Names and records

ENSv2 on Ethereum Sepolia. Addresses are in [constants.json](constants.json). The exact registrar and resolver calls are in [research/04-ensv2-notes.md](../.devdocs/plans/research/04-ensv2-notes.md) and section C of [research/03-crypto-stack-feasibility.md](../.devdocs/plans/research/03-crypto-stack-feasibility.md).

## Names

The parent is `heldapp.eth`. If it is taken, try `held-app.eth`, then `heldhq.eth`, then `heldagent.eth`. The Names lane writes the name it got to `chain/ens/parent.json` as `{ "parent": "…", "resolver": "0x…", "owner": "0x…" }`. Nothing else in the repository names the parent: the Worker reads it from the `PARENT_NAME` variable.

| Name | Is | Address (coin type 60) | Address (coin type 2147483944, Hedera testnet) |
|---|---|---|---|
| `<parent>` | The parent | key 11 | — |
| `agent.<parent>` | HELD's agent | key 1 | key 1 |
| `mira.<parent>` | Helper, paid on Sepolia | key 5 | — |
| `sam.<parent>` | Helper, paid on Sepolia | key 6 | — |
| `jo.<parent>` | Helper, paid on Hedera | key 7 | key 7 |

Subnames are records on our own Permissioned Resolver, reached by wildcard through the Universal Resolver. No token per subname.

## Records

| Record | Kind | On | Value |
|---|---|---|---|
| `held.helpers` | text | parent | Comma-separated labels: `mira,sam,jo` |
| `agent-context` | text | agent and helpers | JSON, see below (ENSIP-26) |
| `agent-endpoint[a2a]` | text | agent and helpers | A URL. Helpers: their bid endpoint, `https://<worker>/v1/helpers/<label>/rfq`. Agent: `https://<worker>/v1/inbox` |
| `agent-endpoint[web]` | text | agent | The live board's URL |
| `payment-preference` | data (ENSIP-31) | helpers | One ERC-7930 address: the token on the chain the helper wants |
| `held.pay` | text | helpers | The same preference in plain form, `eip155:<chainId>:<token>`. Readers use this if the data record cannot be read. |
| `held.record` | text | helpers | JSON `{"done":12,"disputed":0}`. Written back after each settlement by key 8, which may write this key and nothing else. |
| `held.log` | text | agent | The task log's topic id, for example `0.0.1234567` |
| `agent-registration[<registry>][<agentId>]` | text | agent | `1`. Priority 1, after the ERC-8004 registration. `<registry>` is the registry's ERC-7930 address. |

The Worker's URL is not known when the records are first written. Write the records with a placeholder host, and provide a script, `chain/ens/set-endpoints.ts <base-url>`, that rewrites every endpoint record.

### `agent-context` for a helper

```json
{"role":"helper","tasks":["phone","utilities"],"area":"AU","hours":"08:00-20:00","minFee":"6.00","turnaroundHours":4}
```

`tasks` lists the bill categories the helper takes. A helper's agent bids only on a task whose category is in that list.

| Helper | tasks | minFee | turnaroundHours | held.record to start with |
|---|---|---|---|---|
| mira | phone, utilities | 6.00 | 4 | `{"done":12,"disputed":0}` |
| sam | phone, utilities, insurance | 8.00 | 2 | `{"done":31,"disputed":1}` |
| jo | utilities, insurance | 4.00 | 12 | `{"done":9,"disputed":0}` |

So the phone bill goes to Mira, who is paid on Sepolia. The power bill and the car insurance go to Jo, who is cheapest and is paid on Hedera.

### `payment-preference` bytes

ERC-7930: version `0x0001`, chain type `0x0000` (eip155), chain reference length, chain reference, address length `0x14`, address.

| Helper | Token | Bytes |
|---|---|---|
| mira, sam | USDC on Sepolia | `0x0001000003aa36a714` + `1c7D4B196Cb0C7B01d743Fbc6116a902379C7238` |
| jo | USDC on Hedera testnet | `0x0001000002012814` + `0000000000000000000000000000000000001549` |

These layouts are inferred from the standard and have not been run.

## Signed submissions

A helper agent signs each submission with the key its name resolves to (coin type 60), using EIP-191 `personal_sign` over the exact JSON string of `body` as sent. The inbox checks the signature against the address the name resolves to at that moment.
