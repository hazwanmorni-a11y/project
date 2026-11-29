/**
 * Money helpers. Amounts are always integer cents; never use floats for money.
 */
export const CURRENCIES = ["BND", "SGD", "MYR"] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

const SYMBOLS: Record<CurrencyCode, string> = {
  BND: "B$",
  SGD: "S$",
  MYR: "RM",
};

export function currencySymbol(currency: CurrencyCode): string {
  return SYMBOLS[currency];
}

function assertCents(cents: number): void {
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError(`Money must be an integer number of cents, got ${cents}`);
  }
}

/** 150 -> "B$1.50", -2500 -> "-B$25.00", 123456 -> "B$1,234.56" */
export function formatMoney(cents: number, currency: CurrencyCode = "BND"): string {
  assertCents(cents);
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const fraction = (abs % 100).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${SYMBOLS[currency]}${whole}.${fraction}`;
}

/**
 * Parse user input like "1.5", "B$1.50", "1,234.56" into cents.
 * Returns null for anything that is not a valid amount with at most 2 decimals.
 */
export function parseMoneyToCents(input: string): number | null {
  const cleaned = input
    .trim()
    .replace(/^(B\$|S\$|RM|\$)/i, "")
    .replace(/,/g, "")
    .trim();
  const match = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;
  const [, sign, whole, fraction = ""] = match;
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) return null;
  return sign ? -cents : cents;
}

export function sumCents(values: readonly number[]): number {
  return values.reduce((total, value) => {
    assertCents(value);
    return total + value;
  }, 0);
}
