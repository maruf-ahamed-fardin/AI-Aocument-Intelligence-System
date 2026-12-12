/**
 * Exact arithmetic on the API's decimal strings (never floats), used to show whether line items
 * add up. Values are scaled to 4 decimal places, matching the database's Numeric(18, 4).
 */
const SCALE = 4;
const FACTOR = BigInt(10 ** SCALE);
const ZERO = BigInt(0);

export function toUnits(value: string | null | undefined): bigint | null {
  if (value === null || value === undefined) return null;
  const m = /^\s*(-)?(\d+)(?:\.(\d+))?\s*$/.exec(value);
  if (!m) return null;
  const frac = (m[3] ?? "").padEnd(SCALE, "0").slice(0, SCALE);
  const units = BigInt(m[2] + frac);
  return m[1] ? -units : units;
}

export function sumUnits(values: (string | null)[]): bigint | null {
  let total = ZERO;
  for (const v of values) {
    const u = toUnits(v);
    if (u === null) return null;
    total += u;
  }
  return total;
}

export function unitsToString(units: bigint): string {
  const negative = units < ZERO;
  const abs = negative ? -units : units;
  const whole = abs / FACTOR;
  let frac = (abs % FACTOR).toString().padStart(SCALE, "0").replace(/0+$/, "");
  if (frac.length < 2) frac = frac.padEnd(2, "0");
  return `${negative ? "-" : ""}${whole.toString()}.${frac}`;
}

export function absUnits(units: bigint): bigint {
  return units < ZERO ? -units : units;
}

/** 0.02 in units: the same tolerance the backend validator uses. */
export const TOLERANCE_UNITS = BigInt(200);
