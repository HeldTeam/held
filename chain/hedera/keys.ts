// Key derivation for the Hedera lane's scripts. Reads DEMO_MNEMONIC from the environment
// (run with `set -a; . ../../.env; set +a` or bun's --env-file). Never prints a key.
import { mnemonicToAccount } from "viem/accounts";

export const MIRROR = "https://testnet.mirrornode.hedera.com/api/v1";
export const RPC = "https://testnet.hashio.io/api";

export function key(index: number): { address: `0x${string}`; privateKeyHex: string } {
  const m = process.env.DEMO_MNEMONIC;
  if (!m) throw new Error("DEMO_MNEMONIC is not set (load the repo's .env)");
  const acct = mnemonicToAccount(m, { addressIndex: index });
  const pk = acct.getHdKey().privateKey;
  if (!pk) throw new Error(`no private key for index ${index}`);
  return { address: acct.address, privateKeyHex: Buffer.from(pk).toString("hex") };
}

/** The 0.0.x account id for an EVM address. The account must exist (it has received HBAR). */
export async function accountId(evm: string): Promise<{ id: string; completed: boolean }> {
  const r = await fetch(`${MIRROR}/accounts/${evm}`);
  if (!r.ok) throw new Error(`mirror lookup for ${evm}: ${r.status}`);
  const j = (await r.json()) as { account: string; key: { key: string } | null };
  // A hollow account (faucet-funded, never signed) has no key yet and cannot pay native fees.
  return { id: j.account, completed: j.key != null };
}
