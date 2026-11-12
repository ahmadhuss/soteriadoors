import Decimal from "decimal.js";

/**
 * Decimal-safe money helpers. Amounts are expressed in US dollars (USD). Never use JS floats for money arithmetic.
 */
export { Decimal };

export type DecimalLike = Decimal | string | number | { toString(): string };

export const CURRENCY = "USD";

export function dec(value: DecimalLike | null | undefined): Decimal {
  if (value === null || value === undefined || value === "") return new Decimal(0);
  const d = new Decimal(typeof value === "object" && !(value instanceof Decimal) ? value.toString() : value);
  return d.isFinite() ? d : new Decimal(0);
}

/** Round half-up to 2 decimal places (cents). */
export function round2(value: Decimal): Decimal {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

/** Serialise a Decimal for passing across the server/client boundary. */
export function toFixed2(value: DecimalLike): string {
  return round2(dec(value)).toFixed(2);
}

export function formatMoney(value: DecimalLike, currency: string = CURRENCY): string {
  const n = round2(dec(value));
  const [intPart, frac] = n.abs().toFixed(2).split(".");
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${n.isNegative() ? "-" : ""}${currency === "USD" ? "$" : currency + " "}${grouped}.${frac}`;
}

export function formatPercent(value: DecimalLike): string {
  return `${dec(value).toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toFixed(1)}%`;
}

/** Parse user input like "12.5" or "1,200.00"; returns null if invalid or negative. */
export function parseMoneyInput(raw: string): Decimal | null {
  const cleaned = raw.trim().replace(/,/g, "");
  if (cleaned === "" || !/^\d+(\.\d+)?$/.test(cleaned)) return null;
  return new Decimal(cleaned);
}
