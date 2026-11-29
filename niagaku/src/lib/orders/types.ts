export const ORDER_STATUSES = ["new", "confirmed", "preparing", "ready", "completed", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type Fulfilment = "pickup" | "delivery";

export type SnapshotOption = { group: string; choice: string; price_delta_cents: number };

export type OrderItem = {
  product_id: string;
  name: string;
  quantity: number;
  base_price_cents: number;
  unit_price_cents: number;
  options: SnapshotOption[];
  line_total_cents: number;
};
