// Timings, constants and small lookups shared by the runtime and the market.
import constants from "../../shared/constants.json";
import type { Env, Rail } from "./env";

export { constants };

export const MODEL = "claude-opus-5-5";

export function simulate(env: Env): boolean {
  return env.SIMULATE === "1";
}

function num(v: string | undefined, d: number): number {
  const n = v === undefined || v === "" ? NaN : Number(v);
  return Number.isFinite(n) && n >= 0 ? n : d;
}

/** Demo timings from shared/api.md, each overridable by a variable for tests. Milliseconds. */
export function timings(env: Env) {
  return {
    baseAlarm: num(env.BASE_ALARM_SECONDS, 20) * 1000,
    bidWindow: num(env.BID_WINDOW_SECONDS, 12) * 1000,
    silent: num(env.SILENT_SECONDS, 60) * 1000,
    approvalTtl: num(env.APPROVAL_TTL_SECONDS, 90) * 1000,
    coolOff: num(env.COOL_OFF_SECONDS, constants.demo.coolOffSeconds) * 1000,
    coolOffUnchecked: num(env.COOL_OFF_UNCHECKED_SECONDS, constants.demo.coolOffUncheckedSeconds) * 1000,
    confirmGrace: num(env.CONFIRM_GRACE_SECONDS, 60) * 1000,
  };
}

export const COMMISSION_UNITS = BigInt(constants.demo.commission);

export function parentName(env: Env): string {
  return env.PARENT_NAME || "heldapp.eth";
}

export const HELPER_KEYS: Record<string, number> = { mira: 5, sam: 6, jo: 7 };
export const KEY = { server: 1, settlement: 2, owner: 9, recordWriter: 8 } as const;

export function chainId(rail: Rail): number {
  return rail === "sepolia" ? constants.sepolia.chainId : constants.hederaTestnet.chainId;
}

export function explorer(rail: Rail): string {
  return rail === "sepolia" ? constants.sepolia.explorer : constants.hederaTestnet.explorer;
}

export function txUrl(rail: Rail, hash: string): string {
  return rail === "sepolia" ? `${explorer(rail)}/tx/${hash}` : `${explorer(rail)}/transaction/${hash}`;
}

export function addressUrl(rail: Rail, address: string): string {
  return rail === "sepolia" ? `${explorer(rail)}/address/${address}` : `${explorer(rail)}/account/${address}`;
}

export function nativeSymbol(rail: Rail): "WETH" | "HBAR" {
  return rail === "sepolia" ? "WETH" : "HBAR";
}

/** Decimals of the asset the vault sells: WETH wei (18) or tinybar (8). */
export function nativeDecimals(rail: Rail): number {
  return rail === "sepolia" ? 18 : 8;
}

export const ZERO_TASK = `0x${"0".repeat(64)}`;
