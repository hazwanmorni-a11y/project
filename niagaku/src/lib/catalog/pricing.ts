import type { CatalogProduct, Selection } from "./types";

export type SelectionProblem = "required" | "too_many" | "unknown";

/** Check a customer's option picks against the product's rules (mirrors place_order). */
export function validateSelection(
  product: Pick<CatalogProduct, "options">,
  selection: Selection,
): Record<string, SelectionProblem> {
  const problems: Record<string, SelectionProblem> = {};
  for (const option of product.options) {
    const picked = selection[option.id] ?? [];
    if (picked.some((id) => !option.choices.some((c) => c.id === id))) problems[option.id] = "unknown";
    else if (option.required && picked.length === 0) problems[option.id] = "required";
    else if (picked.length > option.max_choices) problems[option.id] = "too_many";
  }
  return problems;
}

/** Unit price including option deltas, never below zero. */
export function unitPriceCents(
  product: Pick<CatalogProduct, "price_cents" | "options">,
  selection: Selection,
): number {
  let total = product.price_cents;
  for (const option of product.options) {
    for (const id of selection[option.id] ?? []) {
      total += option.choices.find((c) => c.id === id)?.price_delta_cents ?? 0;
    }
  }
  return Math.max(total, 0);
}

/** Human labels for chosen options, e.g. ["Sambal: Extra sambal"]. */
export function selectionLabels(product: Pick<CatalogProduct, "options">, selection: Selection): string[] {
  const labels: string[] = [];
  for (const option of product.options) {
    const chosen = (selection[option.id] ?? [])
      .map((id) => option.choices.find((c) => c.id === id)?.label)
      .filter((l): l is string => Boolean(l));
    if (chosen.length) labels.push(`${option.group_name}: ${chosen.join(", ")}`);
  }
  return labels;
}

/** Stable key so the same product with the same options merges into one cart line. */
export function lineKey(productId: string, selection: Selection): string {
  const parts = Object.keys(selection)
    .sort()
    .filter((k) => (selection[k] ?? []).length > 0)
    .map((k) => `${k}=${[...selection[k]].sort().join("+")}`);
  return [productId, ...parts].join("|");
}

/** Default picks: first choice for required single-choice groups. */
export function defaultSelection(product: Pick<CatalogProduct, "options">): Selection {
  const selection: Selection = {};
  for (const option of product.options) {
    selection[option.id] = option.required && option.max_choices === 1 ? [option.choices[0].id] : [];
  }
  return selection;
}
