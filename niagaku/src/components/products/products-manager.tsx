"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ImageIcon, Pencil, Plus, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  deleteCategoryAction,
  reorderCategoriesAction,
  reorderProductsAction,
  saveCategoryAction,
  setAvailabilityAction,
} from "@/lib/actions/catalog";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import { SortableList } from "./sortable-list";

export type ManagedProduct = {
  id: string;
  name: string;
  price_cents: number;
  image_url: string | null;
  is_available: boolean;
  daily_limit: number | null;
  category_id: string | null;
  option_count: number;
};
export type ManagedCategory = { id: string; name: string };

export function ProductsManager({
  businessId,
  isOwner,
  currency,
  initialProducts,
  initialCategories,
}: {
  businessId: string;
  isOwner: boolean;
  currency: CurrencyCode;
  initialProducts: ManagedProduct[];
  initialCategories: ManagedCategory[];
}) {
  const t = useTranslations("products");
  const router = useRouter();
  const [products, setProducts] = useState(initialProducts);
  const [categories, setCategories] = useState(initialCategories);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  // Take fresh server data after router.refresh() (React's "adjust state on prop change" pattern).
  const [seen, setSeen] = useState({ initialProducts, initialCategories });
  if (seen.initialProducts !== initialProducts || seen.initialCategories !== initialCategories) {
    setSeen({ initialProducts, initialCategories });
    setProducts(initialProducts);
    setCategories(initialCategories);
  }
  const categoryName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? t("uncategorised");

  function run(action: () => Promise<{ ok: boolean; error?: string }>, rollback?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        rollback?.();
        setError(result.error ?? t("error"));
      }
      router.refresh();
    });
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      {error ? <Alert variant="destructive">{error}</Alert> : null}

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>{t("items", { count: products.length })}</CardTitle>
          {isOwner ? (
            <Link href={`/app/${businessId}/products/new`} className={buttonVariants({ size: "sm" })}>
              <Plus /> {t("add")}
            </Link>
          ) : null}
        </CardHeader>
        <CardContent>
          {products.length === 0 ? (
            <p className="py-6 text-center text-muted-foreground">{t("empty")}</p>
          ) : (
            <SortableList
              items={products}
              disabled={!isOwner}
              handleLabel={(p) => t("dragLabel", { name: p.name })}
              onReorder={(next) => {
                const prev = products;
                setProducts(next);
                run(
                  () =>
                    reorderProductsAction(
                      businessId,
                      next.map((p) => p.id),
                    ),
                  () => setProducts(prev),
                );
              }}
              renderItem={(p, handle) => (
                <div className="flex items-center gap-2 py-3" data-testid="product-row">
                  {handle}
                  <div className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                    {p.image_url ? (
                      <Image
                        src={p.image_url}
                        alt=""
                        fill
                        sizes="48px"
                        className="object-cover"
                        unoptimized
                      />
                    ) : (
                      <ImageIcon className="size-5 text-muted-foreground" aria-hidden />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{p.name}</p>
                    <p className="truncate text-sm text-muted-foreground">
                      {formatMoney(p.price_cents, currency)} · {categoryName(p.category_id)}
                      {p.option_count ? ` · ${t("optionCount", { count: p.option_count })}` : ""}
                      {p.daily_limit ? ` · ${t("limitShort", { n: p.daily_limit })}` : ""}
                    </p>
                  </div>
                  <label className="flex shrink-0 cursor-pointer flex-col items-center gap-0.5 text-xs">
                    <input
                      type="checkbox"
                      role="switch"
                      className="peer sr-only"
                      checked={p.is_available}
                      aria-label={t("availableLabel", { name: p.name })}
                      onChange={(e) => {
                        const available = e.target.checked;
                        setProducts((list) =>
                          list.map((x) => (x.id === p.id ? { ...x, is_available: available } : x)),
                        );
                        run(
                          () => setAvailabilityAction(businessId, p.id, available),
                          () =>
                            setProducts((list) =>
                              list.map((x) => (x.id === p.id ? { ...x, is_available: !available } : x)),
                            ),
                        );
                      }}
                    />
                    <span
                      aria-hidden
                      className="relative h-6 w-11 rounded-full bg-input transition-colors peer-checked:bg-primary peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-ring after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5"
                    />
                    <span
                      className={p.is_available ? "text-muted-foreground" : "font-medium text-destructive"}
                    >
                      {p.is_available ? t("available") : t("soldOut")}
                    </span>
                  </label>
                  {isOwner ? (
                    <Link
                      href={`/app/${businessId}/products/${p.id}`}
                      className={buttonVariants({ variant: "ghost", size: "icon" })}
                      aria-label={t("editLabel", { name: p.name })}
                    >
                      <Pencil />
                    </Link>
                  ) : null}
                </div>
              )}
            />
          )}
        </CardContent>
      </Card>

      {isOwner ? (
        <CategoriesCard
          businessId={businessId}
          categories={categories}
          setCategories={setCategories}
          run={run}
        />
      ) : null}
    </div>
  );
}

function CategoriesCard({
  businessId,
  categories,
  setCategories,
  run,
}: {
  businessId: string;
  categories: ManagedCategory[];
  setCategories: (c: ManagedCategory[]) => void;
  run: (action: () => Promise<{ ok: boolean; error?: string }>, rollback?: () => void) => void;
}) {
  const t = useTranslations("products");
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("categories")}</CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-4">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            const value = name;
            setName("");
            run(() => saveCategoryAction(businessId, { name: value }));
          }}
        >
          <label htmlFor="new-category" className="sr-only">
            {t("newCategory")}
          </label>
          <Input
            id="new-category"
            placeholder={t("newCategory")}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button type="submit" variant="outline">
            <Plus /> {t("addCategory")}
          </Button>
        </form>
        {categories.length ? (
          <SortableList
            items={categories}
            handleLabel={(c) => t("dragLabel", { name: c.name })}
            onReorder={(next) => {
              const prev = categories;
              setCategories(next);
              run(
                () =>
                  reorderCategoriesAction(
                    businessId,
                    next.map((c) => c.id),
                  ),
                () => setCategories(prev),
              );
            }}
            renderItem={(c, handle) => (
              <div className="flex items-center gap-2 py-2">
                {handle}
                {editing?.id === c.id ? (
                  <form
                    className="flex flex-1 gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const value = editing.name;
                      setEditing(null);
                      run(() => saveCategoryAction(businessId, { id: c.id, name: value }));
                    }}
                  >
                    <label htmlFor={`cat-${c.id}`} className="sr-only">
                      {t("renameLabel", { name: c.name })}
                    </label>
                    <Input
                      id={`cat-${c.id}`}
                      autoFocus
                      value={editing.name}
                      onChange={(e) => setEditing({ id: c.id, name: e.target.value })}
                    />
                    <Button type="submit" size="sm">
                      {t("save")}
                    </Button>
                  </form>
                ) : (
                  <>
                    <span className="flex-1 font-medium">{c.name}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t("renameLabel", { name: c.name })}
                      onClick={() => setEditing({ id: c.id, name: c.name })}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t("deleteCategoryLabel", { name: c.name })}
                      onClick={() => {
                        if (!window.confirm(t("deleteCategoryConfirm", { name: c.name }))) return;
                        run(() => deleteCategoryAction(businessId, c.id));
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </>
                )}
              </div>
            )}
          />
        ) : (
          <p className="text-sm text-muted-foreground">{t("noCategories")}</p>
        )}
        <p className="text-xs text-muted-foreground">
          <Badge variant="muted" className="mr-1">
            {t("tip")}
          </Badge>
          {t("reorderHint")}
        </p>
      </CardContent>
    </Card>
  );
}
