import { lineKey, selectionLabels, unitPriceCents } from "./pricing";
import type { CatalogProduct, Selection } from "./types";

export const MAX_LINES = 30;
export const MAX_QTY = 99;

export type CartLine = {
  key: string;
  product_id: string;
  name: string;
  quantity: number;
  selection: Selection;
  labels: string[];
  unit_price_cents: number;
};

export function addToCart(
  lines: CartLine[],
  product: CatalogProduct,
  selection: Selection,
  quantity: number,
): CartLine[] {
  const key = lineKey(product.id, selection);
  const existing = lines.find((l) => l.key === key);
  if (existing) {
    return lines.map((l) =>
      l.key === key ? { ...l, quantity: Math.min(l.quantity + quantity, MAX_QTY) } : l,
    );
  }
  if (lines.length >= MAX_LINES) return lines;
  return [
    ...lines,
    {
      key,
      product_id: product.id,
      name: product.name,
      quantity: Math.min(Math.max(quantity, 1), MAX_QTY),
      selection,
      labels: selectionLabels(product, selection),
      unit_price_cents: unitPriceCents(product, selection),
    },
  ];
}

export function setQuantity(lines: CartLine[], key: string, quantity: number): CartLine[] {
  if (quantity <= 0) return lines.filter((l) => l.key !== key);
  return lines.map((l) => (l.key === key ? { ...l, quantity: Math.min(quantity, MAX_QTY) } : l));
}

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((n, l) => n + l.quantity, 0);
}

export function cartTotalCents(lines: CartLine[]): number {
  return lines.reduce((n, l) => n + l.unit_price_cents * l.quantity, 0);
}

/**
 * Re-sync a saved cart with the latest catalog: drop removed products and refresh
 * names/prices (the server re-prices anyway; this keeps the display honest).
 */
export function refreshCart(lines: CartLine[], products: CatalogProduct[]): CartLine[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  return lines.flatMap((line) => {
    const product = byId.get(line.product_id);
    if (!product) return [];
    const validOptionIds = new Set(product.options.map((o) => o.id));
    if (Object.keys(line.selection).some((id) => !validOptionIds.has(id))) return [];
    return [
      {
        ...line,
        name: product.name,
        labels: selectionLabels(product, line.selection),
        unit_price_cents: unitPriceCents(product, line.selection),
      },
    ];
  });
}

/** Payload for place_order(): only ids and quantities, never prices. */
export function toOrderItems(lines: CartLine[]) {
  return lines.map((l) => ({
    product_id: l.product_id,
    quantity: l.quantity,
    options: Object.entries(l.selection)
      .filter(([, ids]) => ids.length > 0)
      .map(([option_id, choice_ids]) => ({ option_id, choice_ids })),
  }));
}
