"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { ShoppingBag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { addToCart, cartCount, cartTotalCents, refreshCart, type CartLine } from "@/lib/catalog/cart";
import type { Catalog, CatalogProduct } from "@/lib/catalog/types";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { useStoredValue } from "@/hooks/use-stored-value";
import { CartSheet, type PlacedOrder } from "./cart-sheet";
import { ProductSheet } from "./product-sheet";

const EMPTY_CART: CartLine[] = [];

export function Storefront({ catalog, opensAt }: { catalog: Catalog; opensAt: string | null }) {
  const t = useTranslations("store");
  const { business } = catalog;
  const storageKey = `niagaku:cart:${business.id}`;
  const [saved, saveLines] = useStoredValue<CartLine[]>(storageKey, EMPTY_CART);
  // Re-price the saved cart against the latest menu (the server re-prices again at checkout).
  const lines = useMemo(
    () => refreshCart(Array.isArray(saved) ? saved : [], catalog.products),
    [saved, catalog.products],
  );
  const setLines = (next: CartLine[] | ((prev: CartLine[]) => CartLine[])) =>
    saveLines(typeof next === "function" ? next(lines) : next);
  const [active, setActive] = useState<CatalogProduct | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [placed, setPlaced] = useState<PlacedOrder | null>(null);

  const sections = useMemo(() => {
    const groups = catalog.categories.map((c) => ({
      id: c.id,
      name: c.name,
      products: catalog.products.filter((p) => p.category_id === c.id),
    }));
    const known = new Set(catalog.categories.map((c) => c.id));
    const other = catalog.products.filter((p) => !p.category_id || !known.has(p.category_id));
    if (other.length) groups.push({ id: "other", name: t("other"), products: other });
    return groups.filter((g) => g.products.length > 0);
  }, [catalog, t]);

  const count = cartCount(lines);

  if (catalog.products.length === 0) {
    return <p className="rounded-xl border p-6 text-center text-muted-foreground">{t("noProducts")}</p>;
  }

  return (
    <div className="grid grid-cols-1 gap-4 pb-24">
      {sections.length > 1 ? (
        <nav
          aria-label={t("categories")}
          className="sticky top-0 z-20 -mx-4 overflow-x-auto border-b bg-background/95 px-4 py-2 backdrop-blur"
        >
          <ul className="flex gap-2">
            {sections.map((s) => (
              <li key={s.id}>
                <a
                  href={`#cat-${s.id}`}
                  className="inline-flex h-9 items-center rounded-full border px-4 text-sm font-medium whitespace-nowrap hover:bg-accent"
                >
                  {s.name}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      {sections.map((section) => (
        <section
          key={section.id}
          id={`cat-${section.id}`}
          aria-labelledby={`cat-h-${section.id}`}
          className="scroll-mt-16"
        >
          <h2 id={`cat-h-${section.id}`} className="mb-3 text-lg font-bold">
            {section.name}
          </h2>
          <ul className="grid grid-cols-1 gap-3">
            {section.products.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  disabled={p.sold_out}
                  onClick={() => setActive(p)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-accent",
                    p.sold_out && "cursor-not-allowed opacity-60 hover:bg-transparent",
                  )}
                  aria-label={p.sold_out ? `${p.name}, ${t("soldOut")}` : t("addLabel", { name: p.name })}
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{p.name}</p>
                    {p.description ? (
                      <p className="line-clamp-2 text-sm text-muted-foreground">{p.description}</p>
                    ) : null}
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{formatMoney(p.price_cents, business.currency)}</span>
                      {p.sold_out ? (
                        <Badge variant="muted">{t("soldOut")}</Badge>
                      ) : p.remaining !== null && p.remaining <= 10 ? (
                        <Badge variant="secondary">{t("onlyLeft", { n: p.remaining })}</Badge>
                      ) : null}
                    </div>
                  </div>
                  {p.image_url ? (
                    <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-muted">
                      <Image
                        src={p.image_url}
                        alt=""
                        fill
                        sizes="80px"
                        className="object-cover"
                        unoptimized
                      />
                    </div>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {count > 0 || placed ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="mx-auto flex h-12 w-full max-w-lg items-center justify-between rounded-lg bg-primary px-4 font-semibold text-primary-foreground"
            data-testid="view-cart"
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingBag className="size-5" aria-hidden />
              {placed && count === 0 ? t("yourOrder", { orderNo: placed.orderNo }) : t("viewCart", { count })}
            </span>
            {count > 0 ? <span>{formatMoney(cartTotalCents(lines), business.currency)}</span> : null}
          </button>
        </div>
      ) : null}

      <ProductSheet
        product={active}
        currency={business.currency}
        onClose={() => setActive(null)}
        onAdd={(product, selection, quantity) => {
          setLines((prev) => addToCart(prev, product, selection, quantity));
          setPlaced(null);
          setActive(null);
        }}
      />
      <CartSheet
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        slug={business.slug}
        lines={lines}
        onLinesChange={setLines}
        currency={business.currency}
        canAsap={business.is_open && business.allow_asap}
        canPreorder={business.has_slots}
        timezone={business.timezone}
        today={business.today}
        opensAt={opensAt}
        placed={placed}
        onPlaced={(order) => {
          setPlaced(order);
          setLines([]);
        }}
      />
    </div>
  );
}
