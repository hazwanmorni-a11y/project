import type { OrderStatus } from "./types";

export function orderTotals(orders: { status: OrderStatus; subtotal_cents: number }[]) {
  const counted = orders.filter((o) => o.status !== "cancelled");
  return {
    count: counted.length,
    revenue_cents: counted.reduce((n, o) => n + o.subtotal_cents, 0),
    open: orders.filter((o) => !["completed", "cancelled"].includes(o.status)).length,
  };
}
