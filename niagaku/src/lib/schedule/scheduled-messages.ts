import { formatSlot, formatTimeOfDay } from "./dates";

export const TEMPLATE_KEYS = [
  "booking_confirmed",
  "booking_reminder_24h",
  "booking_reminder_2h",
  "preorder_reminder",
] as const;
export type TemplateKey = (typeof TEMPLATE_KEYS)[number];

type Payload = Record<string, unknown>;
const str = (p: Payload, k: string) => (typeof p[k] === "string" ? (p[k] as string) : "");

/**
 * Text for a queued message (click-to-chat in Phase 2; Phase 4 maps the same
 * template keys to approved WhatsApp templates).
 */
export function buildScheduledMessage(key: TemplateKey, payload: Payload, siteUrl: string): string {
  const tz = str(payload, "timezone") || "Asia/Brunei";
  const name = str(payload, "customer_name");
  const business = str(payload, "business_name");
  switch (key) {
    case "booking_confirmed":
      return `Hi ${name}, your booking ${str(payload, "booking_no")} for ${str(payload, "service_name")} with ${str(payload, "member_name")} on ${formatSlot(str(payload, "start_at"), tz)} is confirmed ✅\n\nView or change: ${siteUrl}/a/${str(payload, "token")}`;
    case "booking_reminder_24h":
      return `Hi ${name}, a reminder of your ${str(payload, "service_name")} at ${business} tomorrow, ${formatSlot(str(payload, "start_at"), tz)}. See you then! 💈\n\nNeed to change it? ${siteUrl}/a/${str(payload, "token")}`;
    case "booking_reminder_2h":
      return `Hi ${name}, see you at ${formatTimeOfDay(str(payload, "start_at"), tz)} today for your ${str(payload, "service_name")} at ${business}. 🙂`;
    case "preorder_reminder": {
      const how = str(payload, "fulfilment") === "delivery" ? "delivery" : "pickup";
      return `Hi ${name}, your pre-order ${str(payload, "order_no")} from ${business} is scheduled for ${how} at ${formatTimeOfDay(str(payload, "scheduled_for"), tz)} today.\n\nOrder status: ${siteUrl}/o/${str(payload, "token")}`;
    }
  }
}
