/**
 * Phone helpers. Numbers are stored in E.164 (e.g. +6737123456).
 * Default country is Brunei (+673), configurable per call.
 */
export const DEFAULT_COUNTRY_CODE = "673";

/** Known national subscriber-number lengths. Others fall back to generic E.164 rules. */
const NATIONAL_LENGTHS: Record<string, { min: number; max: number; trunkZero: boolean }> = {
  "673": { min: 7, max: 7, trunkZero: false }, // Brunei
  "65": { min: 8, max: 8, trunkZero: false }, // Singapore
  "60": { min: 8, max: 10, trunkZero: true }, // Malaysia
};

const E164 = /^\+[1-9]\d{6,14}$/;

export function isE164(value: string): boolean {
  return E164.test(value);
}

/**
 * Normalise free-form input into E.164, or return null if it cannot be a valid number.
 *   "712 3456"        -> "+6737123456"
 *   "+673 712-3456"   -> "+6737123456"
 *   "00 65 9123 4567" -> "+6591234567"
 *   "012-345 6789" (default 60) -> "+60123456789"
 */
export function normalizePhone(
  input: string,
  defaultCountryCode: string = DEFAULT_COUNTRY_CODE,
): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (/[^\d\s()+.-]/.test(trimmed)) return null;

  let digits = trimmed.replace(/[^\d+]/g, "");
  if (digits.lastIndexOf("+") > 0) return null;

  let international: string;
  if (digits.startsWith("+")) {
    international = digits.slice(1);
  } else if (digits.startsWith("00")) {
    international = digits.slice(2);
  } else {
    const rule = NATIONAL_LENGTHS[defaultCountryCode];
    if (rule?.trunkZero && digits.startsWith("0")) digits = digits.slice(1);
    if (rule && digits.length >= rule.min && digits.length <= rule.max) {
      international = defaultCountryCode + digits;
    } else if (!rule && digits.length >= 6) {
      international = defaultCountryCode + digits.replace(/^0/, "");
    } else {
      international = digits; // maybe already includes a country code
    }
  }

  const candidate = `+${international}`;
  if (!isE164(candidate)) return null;

  // Apply country-specific length checks when we know the country.
  for (const [code, rule] of Object.entries(NATIONAL_LENGTHS)) {
    if (international.startsWith(code)) {
      const national = international.slice(code.length);
      if (national.length < rule.min || national.length > rule.max) return null;
      break;
    }
  }
  return candidate;
}

/** Digits only, as wa.me expects ("+6737123456" -> "6737123456"). */
export function toWaDigits(e164: string): string {
  return e164.replace(/\D/g, "");
}

/** "+6737123456" -> "+673 712 3456" for display. */
export function formatPhoneForDisplay(e164: string): string {
  if (e164.startsWith("+673") && e164.length === 11) {
    return `+673 ${e164.slice(4, 7)} ${e164.slice(7)}`;
  }
  return e164;
}
