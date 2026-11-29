import { describe, expect, it } from "vitest";
import {
  addToCart,
  cartCount,
  cartTotalCents,
  refreshCart,
  setQuantity,
  toOrderItems,
} from "@/lib/catalog/cart";
import {
  defaultSelection,
  lineKey,
  selectionLabels,
  unitPriceCents,
  validateSelection,
} from "@/lib/catalog/pricing";
import type { CatalogProduct } from "@/lib/catalog/types";

export const katok: CatalogProduct = {
  id: "p-katok",
  category_id: "c1",
  name: "Nasi Katok Ayam",
  description: null,
  price_cents: 150,
  image_url: null,
  remaining: null,
  sold_out: false,
  options: [
    {
      id: "o-sambal",
      group_name: "Sambal",
      required: true,
      max_choices: 1,
      choices: [
        { id: "normal", label: "Normal", price_delta_cents: 0 },
        { id: "extra", label: "Extra sambal", price_delta_cents: 50 },
      ],
    },
    {
      id: "o-addons",
      group_name: "Add-ons",
      required: false,
      max_choices: 2,
      choices: [
        { id: "egg", label: "Egg", price_delta_cents: 50 },
        { id: "chicken", label: "Extra chicken", price_delta_cents: 100 },
        { id: "nosambal", label: "Less rice", price_delta_cents: -500 },
      ],
    },
  ],
};

describe("pricing", () => {
  it("adds option deltas to the base price", () => {
    expect(unitPriceCents(katok, { "o-sambal": ["extra"] })).toBe(200);
    expect(unitPriceCents(katok, { "o-sambal": ["normal"], "o-addons": ["egg", "chicken"] })).toBe(300);
  });
  it("never goes below zero", () => {
    expect(unitPriceCents(katok, { "o-addons": ["nosambal"] })).toBe(0);
  });
  it("validates required, max and unknown choices", () => {
    expect(validateSelection(katok, {})).toEqual({ "o-sambal": "required" });
    expect(
      validateSelection(katok, { "o-sambal": ["normal"], "o-addons": ["egg", "chicken", "nosambal"] }),
    ).toEqual({
      "o-addons": "too_many",
    });
    expect(validateSelection(katok, { "o-sambal": ["gold"] })).toEqual({ "o-sambal": "unknown" });
    expect(validateSelection(katok, { "o-sambal": ["extra"] })).toEqual({});
  });
  it("defaults required single-choice groups to the first choice", () => {
    expect(defaultSelection(katok)).toEqual({ "o-sambal": ["normal"], "o-addons": [] });
  });
  it("builds readable labels", () => {
    expect(selectionLabels(katok, { "o-sambal": ["extra"], "o-addons": ["egg", "chicken"] })).toEqual([
      "Sambal: Extra sambal",
      "Add-ons: Egg, Extra chicken",
    ]);
  });
  it("line keys ignore pick order and empty groups", () => {
    expect(lineKey("p", { b: ["y", "x"], a: [] })).toBe(lineKey("p", { b: ["x", "y"] }));
    expect(lineKey("p", { b: ["x"] })).not.toBe(lineKey("p", { b: ["y"] }));
  });
});

describe("cart", () => {
  it("merges identical lines and keeps different options separate", () => {
    let cart = addToCart([], katok, { "o-sambal": ["extra"] }, 1);
    cart = addToCart(cart, katok, { "o-sambal": ["extra"] }, 1);
    cart = addToCart(cart, katok, { "o-sambal": ["normal"] }, 1);
    expect(cart).toHaveLength(2);
    expect(cartCount(cart)).toBe(3);
    expect(cartTotalCents(cart)).toBe(2 * 200 + 150);
  });
  it("changes and removes quantities", () => {
    const cart = addToCart([], katok, { "o-sambal": ["extra"] }, 2);
    expect(cartCount(setQuantity(cart, cart[0].key, 5))).toBe(5);
    expect(setQuantity(cart, cart[0].key, 0)).toEqual([]);
    expect(setQuantity(cart, cart[0].key, 500)[0].quantity).toBe(99);
  });
  it("refreshes prices and drops products that disappeared", () => {
    const cart = addToCart([], katok, { "o-sambal": ["extra"] }, 1);
    expect(refreshCart(cart, [{ ...katok, price_cents: 300 }])[0].unit_price_cents).toBe(350);
    expect(refreshCart(cart, [])).toEqual([]);
  });
  it("sends only ids and quantities to the server", () => {
    const cart = addToCart([], katok, { "o-sambal": ["extra"], "o-addons": [] }, 2);
    expect(toOrderItems(cart)).toEqual([
      { product_id: "p-katok", quantity: 2, options: [{ option_id: "o-sambal", choice_ids: ["extra"] }] },
    ]);
  });
});
