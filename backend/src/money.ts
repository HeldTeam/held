// Money helpers. Dollars are decimal strings ("64.20"); USDC units are 6-decimal integers.

export function toUnits(dollars: string | number): bigint {
  const s = typeof dollars === "number" ? dollars.toFixed(6) : dollars.trim();
  if (!/^\d+(\.\d+)?$/.test(s)) throw new Error(`not an amount: ${s}`);
  const [whole, frac = ""] = s.split(".");
  return BigInt(whole) * 1_000_000n + BigInt((frac + "000000").slice(0, 6));
}

/** Units to a dollar string with two decimals, rounding down beyond cents. */
export function fromUnits(units: bigint): string {
  const neg = units < 0n;
  const u = neg ? -units : units;
  const whole = u / 1_000_000n;
  const cents = (u % 1_000_000n) / 10_000n;
  return `${neg ? "-" : ""}${whole}.${cents.toString().padStart(2, "0")}`;
}

/** "$6" for whole dollars, "$64.20" otherwise. For lines the user reads. */
export function say(dollars: string | bigint): string {
  const d = typeof dollars === "bigint" ? fromUnits(dollars) : fromUnits(toUnits(dollars));
  return "$" + (d.endsWith(".00") ? d.slice(0, -3) : d);
}

export function isAmount(s: unknown): s is string {
  return typeof s === "string" && /^\d+(\.\d{1,6})?$/.test(s.trim());
}

/** A fixed-point integer to a decimal string with up to `shown` decimals, trailing zeros cut. */
export function formatFixed(value: bigint, decimals: number, shown = 6): string {
  const base = 10n ** BigInt(decimals);
  const whole = value / base;
  let frac = (value % base).toString().padStart(decimals, "0").slice(0, shown);
  frac = frac.replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : `${whole}`;
}

export function randomHex(bytes: number): `0x${string}` {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return `0x${Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("")}`;
}

export function randomToken(bytes = 24): string {
  return randomHex(bytes).slice(2);
}
