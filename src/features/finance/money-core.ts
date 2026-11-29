// Pure money-string rules (no framework imports). Money is a decimal STRING end to end; never a float.

/** numeric(15,2): up to 13 integer digits and 2 decimals. */
const MONEY_RE = /^-?\d{1,13}(\.\d{1,2})?$/;

export const isMoney = (v: unknown): v is string => typeof v === "string" && MONEY_RE.test(v);

export const isPositiveMoney = (v: unknown): v is string => isMoney(v) && !v.startsWith("-") && /[1-9]/.test(v);

export const isHexColor = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);

export const isIconSlug = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9-]{1,40}$/.test(v);

/** Signed, non-zero: goal contributions (negative = withdrawal). */
export const isNonZeroMoney = (v: unknown): v is string => isMoney(v) && /[1-9]/.test(v);

/** Exact integer cents from a money string ("12.5" -> 1250n). Callers must validate with isMoney first. */
export function toCents(v: string): bigint {
  const neg = v.startsWith("-");
  const [whole = "0", frac = ""] = (neg ? v.slice(1) : v).split(".");
  const cents = BigInt(whole) * BigInt(100) + BigInt((frac + "00").slice(0, 2));
  return neg ? -cents : cents;
}
