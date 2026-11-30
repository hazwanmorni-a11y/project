import { formatMoney, type CurrencyCode } from "../money";
import { formatSlot } from "../schedule/dates";
import type { Fulfilment, OrderItem, OrderStatus } from "./types";

export type OrderMessageInput = {
  order_no: string;
  business_name: string;
  items: OrderItem[];
  subtotal_cents: number;
  currency: CurrencyCode;
  fulfilment: Fulfilment;
  address: string | null;
  customer_name: string;
  notes: string | null;
  status_url: string;
  /** Pre-orders: pickup/delivery time, shown in the business time zone. */
  scheduled_for?: string | null;
  timezone?: string;
};

function delta(cents: number, currency: CurrencyCode): string {
  if (cents === 0) return "";
  return ` (${cents > 0 ? "+" : ""}${formatMoney(cents, currency)})`;
}

/**
 * The order message the customer sends to the business on WhatsApp.
 * Uses WhatsApp *bold*. Kept compact so wa.me links stay short.
 */
export function buildOrderMessage(o: OrderMessageInput): string {
  const lines: string[] = [`🛒 *New order ${o.order_no}*`, o.business_name, ""];
  for (const item of o.items) {
    lines.push(`${item.quantity} × ${item.name} — ${formatMoney(item.line_total_cents, o.currency)}`);
    for (const opt of item.options) {
      lines.push(`   ↳ ${opt.group}: ${opt.choice}${delta(opt.price_delta_cents, o.currency)}`);
    }
  }
  lines.push("");
  lines.push(
    `*Total: ${formatMoney(o.subtotal_cents, o.currency)}*${o.fulfilment === "delivery" ? " (excl. delivery)" : ""}`,
  );
  lines.push(o.fulfilment === "delivery" ? `🛵 Delivery to: ${o.address ?? ""}` : "🛍️ Pickup");
  if (o.scheduled_for) lines.push(`🕒 ${formatSlot(o.scheduled_for, o.timezone ?? "Asia/Brunei")}`);
  lines.push(`👤 ${o.customer_name}`);
  if (o.notes) lines.push(`📝 ${o.notes}`);
  lines.push("", `Order status: ${o.status_url}`);
  return lines.join("\n");
}

export type StatusMessageInput = {
  status: OrderStatus;
  order_no: string;
  business_name: string;
  customer_name: string;
  fulfilment: Fulfilment;
  status_url: string;
};

/** Update the business sends to the customer after a status change (click-to-chat). */
export function buildStatusMessage(i: StatusMessageInput): string {
  const greeting = `Hi ${i.customer_name},`;
  const body: Record<OrderStatus, string> = {
    new: `we received your order ${i.order_no} from ${i.business_name}. We'll confirm it shortly.`,
    confirmed: `your order ${i.order_no} from ${i.business_name} is confirmed ✅`,
    preparing: `your order ${i.order_no} is being prepared 👩‍🍳`,
    ready:
      i.fulfilment === "delivery"
        ? `your order ${i.order_no} is ready and will be on its way soon 🛵`
        : `your order ${i.order_no} is ready for pickup 🎉`,
    completed: `thank you for your order ${i.order_no} from ${i.business_name}! 🙏`,
    cancelled: `sorry, your order ${i.order_no} from ${i.business_name} has been cancelled. Please reply if you have any questions.`,
  };
  return `${greeting} ${body[i.status]}\n\nOrder status: ${i.status_url}`;
}
