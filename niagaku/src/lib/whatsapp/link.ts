import { normalizePhone, toWaDigits } from "../phone";

/**
 * Build a click-to-chat link: https://wa.me/<digits>?text=<encoded>.
 * - `number` may be E.164 or local input; it is normalised (default +673).
 * - Line breaks are normalised to \n and encoded as %0A; emojis are UTF-8 percent-encoded.
 * Throws if the number is not valid, so a broken link is never shown to a customer.
 */
export function buildWaLink(number: string, message?: string): string {
  const e164 = normalizePhone(number);
  if (!e164) throw new Error(`Invalid WhatsApp number: ${number}`);
  const base = `https://wa.me/${toWaDigits(e164)}`;
  const text = (message ?? "").replace(/\r\n?/g, "\n");
  if (!text.trim()) return base;
  return `${base}?text=${encodeURIComponent(text)}`;
}

/** Share link with no recipient: WhatsApp asks the person who to send it to. */
export function buildWaShareLink(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message.replace(/\r\n?/g, "\n"))}`;
}
