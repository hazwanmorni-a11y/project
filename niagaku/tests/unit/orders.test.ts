import { describe, expect, it } from "vitest";
import { buildOrderMessage, buildStatusMessage } from "@/lib/orders/messages";
import { orderTotals } from "@/lib/orders/totals";
import { buildWaLink } from "@/lib/whatsapp";
import type { OrderItem } from "@/lib/orders/types";

const twoKatok: OrderItem = {
  product_id: "p1",
  name: "Nasi Katok Ayam",
  quantity: 2,
  base_price_cents: 150,
  unit_price_cents: 200,
  options: [{ group: "Sambal", choice: "Extra sambal", price_delta_cents: 50 }],
  line_total_cents: 400,
};

const base = {
  order_no: "WD-0001",
  business_name: "Warung Demo",
  items: [twoKatok],
  subtotal_cents: 400,
  currency: "BND" as const,
  fulfilment: "pickup" as const,
  address: null,
  customer_name: "Ali",
  notes: "Kurang pedas",
  status_url: "https://niagaku.app/o/0123456789abcdef0123456789abcdef",
};

describe("buildOrderMessage", () => {
  it("formats 2 nasi katok with extra sambal exactly", () => {
    expect(buildOrderMessage(base)).toBe(
      [
        "🛒 *New order WD-0001*",
        "Warung Demo",
        "",
        "2 × Nasi Katok Ayam — B$4.00",
        "   ↳ Sambal: Extra sambal (+B$0.50)",
        "",
        "*Total: B$4.00*",
        "🛍️ Pickup",
        "👤 Ali",
        "📝 Kurang pedas",
        "",
        "Order status: https://niagaku.app/o/0123456789abcdef0123456789abcdef",
      ].join("\n"),
    );
  });
  it("shows delivery address and that delivery is not included", () => {
    const msg = buildOrderMessage({
      ...base,
      fulfilment: "delivery",
      address: "Lot 12, Jalan Pretty",
      notes: null,
    });
    expect(msg).toContain("*Total: B$4.00* (excl. delivery)");
    expect(msg).toContain("🛵 Delivery to: Lot 12, Jalan Pretty");
    expect(msg).not.toContain("📝");
  });
  it("omits zero deltas and shows discounts", () => {
    const msg = buildOrderMessage({
      ...base,
      items: [
        {
          ...twoKatok,
          options: [
            { group: "Sambal", choice: "Normal", price_delta_cents: 0 },
            { group: "Size", choice: "Small", price_delta_cents: -50 },
          ],
        },
      ],
    });
    expect(msg).toContain("   ↳ Sambal: Normal\n");
    expect(msg).toContain("   ↳ Size: Small (-B$0.50)");
  });
  it("keeps the wa.me link short enough for 30 lines", () => {
    const items = Array.from({ length: 30 }, (_, i) => ({
      ...twoKatok,
      name: `Item number ${i + 1}`,
      options: [],
    }));
    const url = buildWaLink("+6737123456", buildOrderMessage({ ...base, items, notes: "x".repeat(300) }));
    expect(url.length).toBeLessThan(4000);
  });
});

describe("buildStatusMessage", () => {
  const input = { ...base, status: "ready" as const };
  it("pickup vs delivery wording", () => {
    expect(buildStatusMessage(input)).toBe(
      "Hi Ali, your order WD-0001 is ready for pickup 🎉\n\nOrder status: " + base.status_url,
    );
    expect(buildStatusMessage({ ...input, fulfilment: "delivery" })).toContain("on its way soon 🛵");
  });
  it("has a message for every status", () => {
    for (const status of ["new", "confirmed", "preparing", "ready", "completed", "cancelled"] as const) {
      expect(buildStatusMessage({ ...input, status })).toMatch(/^Hi Ali, .+WD-0001/);
    }
  });
});

describe("orderTotals", () => {
  it("excludes cancelled orders from count and revenue", () => {
    expect(
      orderTotals([
        { status: "new", subtotal_cents: 400 },
        { status: "completed", subtotal_cents: 150 },
        { status: "cancelled", subtotal_cents: 999 },
      ]),
    ).toEqual({ count: 2, revenue_cents: 550, open: 1 });
  });
});
