// Keys from DEMO_MNEMONIC by index (shared/constants.json). Never logged.
import { mnemonicToAccount, type HDAccount } from "viem/accounts";
import type { Env } from "./env";

const cache = new Map<string, HDAccount>();

export function account(env: Env, index: number): HDAccount {
  if (!env.DEMO_MNEMONIC) throw new Error("DEMO_MNEMONIC is not set");
  const tag = `${env.DEMO_MNEMONIC.length}:${env.DEMO_MNEMONIC.slice(0, 6)}:${index}`;
  let a = cache.get(tag);
  if (!a) {
    a = mnemonicToAccount(env.DEMO_MNEMONIC, { addressIndex: index });
    cache.set(tag, a);
  }
  return a;
}
