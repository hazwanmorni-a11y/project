import { formatMoney, type CurrencyCode } from "../money";
import { formatSlot } from "../schedule/dates";
import type { BookingStatus } from "./types";

export type BookingMessageInput = {
  booking_no: string;
  business_name: string;
  service_name: string;
  duration_minutes: number;
  price_cents: number;
  currency: CurrencyCode;
  member_name: string;
  start_at: string;
  timezone: string;
  customer_name: string;
  notes: string | null;
  manage_url: string;
};

/** Customer -> business, right after booking online. */
export function buildBookingMessage(b: BookingMessageInput): string {
  const lines = [
    `📅 *New booking ${b.booking_no}*`,
    b.business_name,
    "",
    `${b.service_name} (${b.duration_minutes} min) — ${formatMoney(b.price_cents, b.currency)}`,
    `🕒 ${formatSlot(b.start_at, b.timezone)}`,
    `💈 With: ${b.member_name}`,
    `👤 ${b.customer_name}`,
  ];
  if (b.notes) lines.push(`📝 ${b.notes}`);
  lines.push("", `Manage booking: ${b.manage_url}`);
  return lines.join("\n");
}

/** Customer -> business after a self-service change. */
export function buildBookingChangeMessage(
  kind: "rescheduled" | "cancelled",
  b: Pick<
    BookingMessageInput,
    "booking_no" | "service_name" | "start_at" | "timezone" | "customer_name" | "manage_url"
  >,
): string {
  return kind === "rescheduled"
    ? `Hi, this is ${b.customer_name}. I moved my booking ${b.booking_no} (${b.service_name}) to ${formatSlot(b.start_at, b.timezone)}.\n\n${b.manage_url}`
    : `Hi, this is ${b.customer_name}. I cancelled my booking ${b.booking_no} (${b.service_name}, ${formatSlot(b.start_at, b.timezone)}). Sorry for any trouble.`;
}

export type BookingStatusMessageInput = {
  status: BookingStatus;
  booking_no: string;
  business_name: string;
  service_name: string;
  member_name: string;
  customer_name: string;
  start_at: string;
  timezone: string;
  manage_url: string;
};

/** Business -> customer after a status change. */
export function buildBookingStatusMessage(i: BookingStatusMessageInput): string {
  const when = formatSlot(i.start_at, i.timezone);
  const body: Record<BookingStatus, string> = {
    pending: `we received your booking ${i.booking_no} for ${i.service_name} on ${when}. We'll confirm it shortly.`,
    confirmed: `your booking ${i.booking_no} for ${i.service_name} with ${i.member_name} on ${when} is confirmed ✅`,
    completed: `thank you for visiting ${i.business_name}! 🙏 See you again soon.`,
    no_show: `we missed you today for ${i.service_name} (${when}). Reply here if you'd like to book another time.`,
    cancelled: `your booking ${i.booking_no} for ${i.service_name} on ${when} has been cancelled. Reply here if you have any questions.`,
  };
  const link =
    i.status === "pending" || i.status === "confirmed" ? `\n\nView or change: ${i.manage_url}` : "";
  return `Hi ${i.customer_name}, ${body[i.status]}${link}`;
}
