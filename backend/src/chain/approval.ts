// The phone approval message (shared/contracts.md): eleven 32-byte big-endian fields, 352 bytes.
import { bytesToHex, hexToBytes } from "viem";

export const P256_N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
const HALF_N = P256_N / 2n;

export type ApprovalFields = {
  vault: string;
  chainId: number | bigint;
  nonce: bigint;
  taskId: string;
  helperName: string;
  helper: string;
  amount: bigint;
  fee: bigint;
  deadline: bigint;
  maxIn: bigint;
};

/** DNS wire format: length-prefixed labels, then a zero byte. */
export function dnsEncode(name: string): `0x${string}` {
  const parts = name.split(".").filter(Boolean);
  const out: number[] = [];
  for (const p of parts) {
    const b = new TextEncoder().encode(p);
    if (b.length > 255) throw new Error("label too long");
    out.push(b.length, ...b);
  }
  out.push(0);
  return bytesToHex(new Uint8Array(out));
}

function word(v: bigint): Uint8Array {
  const out = new Uint8Array(32);
  let x = v;
  for (let i = 31; i >= 0; i--) {
    out[i] = Number(x & 0xffn);
    x >>= 8n;
  }
  return out;
}

function addrWord(a: string): Uint8Array {
  return word(BigInt(a));
}

export async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
}

export async function approvalMessage(f: ApprovalFields): Promise<Uint8Array> {
  const nameHash = await sha256(hexToBytes(dnsEncode(f.helperName)));
  const parts = [
    addrWord(f.vault),
    word(BigInt(f.chainId)),
    word(f.nonce),
    word(1n),
    hexToBytes(f.taskId as `0x${string}`),
    nameHash,
    addrWord(f.helper),
    word(f.amount),
    word(f.fee),
    word(f.deadline),
    word(f.maxIn),
  ];
  const msg = new Uint8Array(352);
  parts.forEach((p, i) => {
    if (p.length !== 32) throw new Error(`field ${i + 1} is ${p.length} bytes`);
    msg.set(p, i * 32);
  });
  return msg;
}

/** Replaces s with n - s when s is in the upper half, as OpenZeppelin's P256.verify requires. */
export function normalizeSignature(sig: string): `0x${string}` {
  const hex = sig.startsWith("0x") ? sig.slice(2) : sig;
  if (!/^[0-9a-fA-F]{128}$/.test(hex)) throw new Error("signature must be 64 bytes r || s");
  const r = hex.slice(0, 64);
  let s = BigInt("0x" + hex.slice(64));
  if (s > HALF_N) s = P256_N - s;
  return `0x${r}${s.toString(16).padStart(64, "0")}`;
}

export function isLowS(sig: string): boolean {
  const hex = sig.startsWith("0x") ? sig.slice(2) : sig;
  return BigInt("0x" + hex.slice(64)) <= HALF_N;
}

/** Verifies a P-256 signature over sha256(message), the way the vault does (low s required). */
export async function verifyP256(
  key: { x: string; y: string },
  message: Uint8Array,
  sig: string,
): Promise<boolean> {
  try {
    if (!isLowS(sig)) return false;
    const raw = new Uint8Array(65);
    raw[0] = 4;
    raw.set(hexToBytes(key.x as `0x${string}`), 1);
    raw.set(hexToBytes(key.y as `0x${string}`), 33);
    const k = await crypto.subtle.importKey("raw", raw, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, k, hexToBytes(sig as `0x${string}`), message);
  } catch {
    return false;
  }
}
