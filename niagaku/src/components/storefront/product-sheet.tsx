"use client";

import { useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { MAX_QTY } from "@/lib/catalog/cart";
import { defaultSelection, unitPriceCents, validateSelection } from "@/lib/catalog/pricing";
import type { CatalogProduct, Selection } from "@/lib/catalog/types";
import { formatMoney, type CurrencyCode } from "@/lib/money";

export function QuantityStepper({
  value,
  onChange,
  min = 1,
  label,
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  label: string;
}) {
  const t = useTranslations("store");
  return (
    <div className="inline-flex items-center gap-1" role="group" aria-label={label}>
      <Button
        variant="outline"
        size="icon"
        aria-label={t("decrease")}
        onClick={() => onChange(value - 1)}
        disabled={value <= min}
      >
        <Minus />
      </Button>
      <span className="w-8 text-center text-base font-semibold tabular-nums" aria-live="polite">
        {value}
      </span>
      <Button
        variant="outline"
        size="icon"
        aria-label={t("increase")}
        onClick={() => onChange(value + 1)}
        disabled={value >= MAX_QTY}
      >
        <Plus />
      </Button>
    </div>
  );
}

export function ProductSheet({
  product,
  currency,
  onClose,
  onAdd,
}: {
  product: CatalogProduct | null;
  currency: CurrencyCode;
  onClose: () => void;
  onAdd: (product: CatalogProduct, selection: Selection, quantity: number) => void;
}) {
  return (
    <Sheet open={Boolean(product)} onClose={onClose} title={product?.name ?? ""}>
      {product ? (
        <ProductSheetBody key={product.id} product={product} currency={currency} onAdd={onAdd} />
      ) : null}
    </Sheet>
  );
}

function ProductSheetBody({
  product,
  currency,
  onAdd,
}: {
  product: CatalogProduct;
  currency: CurrencyCode;
  onAdd: (product: CatalogProduct, selection: Selection, quantity: number) => void;
}) {
  const t = useTranslations("store");
  const [selection, setSelection] = useState<Selection>(() => defaultSelection(product));
  const [quantity, setQuantity] = useState(1);
  const [showErrors, setShowErrors] = useState(false);
  const problems = validateSelection(product, selection);
  const unit = unitPriceCents(product, selection);
  const maxQty = product.remaining ?? MAX_QTY;

  function toggle(optionId: string, choiceId: string, single: boolean, max: number) {
    setSelection((prev) => {
      const current = prev[optionId] ?? [];
      if (single) return { ...prev, [optionId]: [choiceId] };
      if (current.includes(choiceId)) return { ...prev, [optionId]: current.filter((c) => c !== choiceId) };
      if (current.length >= max) return prev;
      return { ...prev, [optionId]: [...current, choiceId] };
    });
  }

  return (
    <div className="grid gap-5">
      {product.image_url ? (
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-muted">
          <Image
            src={product.image_url}
            alt=""
            fill
            sizes="(max-width: 640px) 100vw, 512px"
            className="object-cover"
            unoptimized
          />
        </div>
      ) : null}
      {product.description ? <p className="text-muted-foreground">{product.description}</p> : null}
      <p className="text-lg font-semibold">{formatMoney(product.price_cents, currency)}</p>

      {product.options.map((option) => {
        const single = option.max_choices === 1;
        const picked = selection[option.id] ?? [];
        const problem = showErrors ? problems[option.id] : undefined;
        return (
          <fieldset
            key={option.id}
            className="grid gap-2"
            aria-describedby={problem ? `${option.id}-err` : undefined}
          >
            <legend className="mb-1 flex w-full items-center justify-between gap-2">
              <span className="font-medium">{option.group_name}</span>
              <span className="text-xs text-muted-foreground">
                {option.required ? t("required") : t("optional")}
                {!single ? ` · ${t("chooseUpTo", { n: option.max_choices })}` : ""}
              </span>
            </legend>
            {option.choices.map((choice) => {
              const checked = picked.includes(choice.id);
              const disabled = !single && !checked && picked.length >= option.max_choices;
              return (
                <label
                  key={choice.id}
                  className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 has-[:checked]:border-primary has-[:checked]:bg-secondary has-[:disabled]:opacity-50"
                >
                  <input
                    type={single ? "radio" : "checkbox"}
                    name={`opt-${option.id}`}
                    className="size-4 accent-[var(--primary)]"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => toggle(option.id, choice.id, single, option.max_choices)}
                  />
                  <span className="flex-1">{choice.label}</span>
                  {choice.price_delta_cents !== 0 ? (
                    <span className="text-sm text-muted-foreground">
                      {choice.price_delta_cents > 0 ? "+" : ""}
                      {formatMoney(choice.price_delta_cents, currency)}
                    </span>
                  ) : null}
                </label>
              );
            })}
            {!option.required && single && picked.length > 0 ? (
              <button
                type="button"
                className="justify-self-start text-sm text-primary underline-offset-4 hover:underline"
                onClick={() => setSelection((prev) => ({ ...prev, [option.id]: [] }))}
              >
                {t("clearChoice")}
              </button>
            ) : null}
            {problem ? (
              <p id={`${option.id}-err`} className="text-sm text-destructive">
                {problem === "required" ? t("pickOne") : t("tooMany", { n: option.max_choices })}
              </p>
            ) : null}
          </fieldset>
        );
      })}

      <div className="flex items-center justify-between gap-3">
        <QuantityStepper
          value={quantity}
          label={t("quantity")}
          onChange={(n) => setQuantity(Math.max(1, Math.min(n, maxQty)))}
        />
        <Button
          size="lg"
          className="flex-1"
          onClick={() => {
            if (Object.keys(problems).length) return setShowErrors(true);
            onAdd(product, selection, quantity);
          }}
        >
          {t("addToCart", { price: formatMoney(unit * quantity, currency) })}
        </Button>
      </div>
    </div>
  );
}
