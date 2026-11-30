"use client";

import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Check, Copy, ExternalLink, MessageCircle, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { placeOrderAction } from "@/lib/actions/orders";
import { cartTotalCents, setQuantity, toOrderItems, type CartLine } from "@/lib/catalog/cart";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import { checkoutSchema, type CheckoutFormValues, type CheckoutInput } from "@/lib/validation/order";
import { QuantityStepper } from "./product-sheet";
import { WhenPicker } from "./when-picker";

const CUSTOMER_KEY = "niagaku:customer";

export type PlacedOrder = { orderNo: string; statusUrl: string; message: string; waUrl: string };

function loadCustomer(): Partial<CheckoutFormValues> {
  try {
    return JSON.parse(localStorage.getItem(CUSTOMER_KEY) ?? "{}");
  } catch {
    return {};
  }
}

export function CartSheet({
  open,
  onClose,
  slug,
  lines,
  onLinesChange,
  currency,
  canAsap,
  canPreorder,
  timezone,
  today,
  opensAt,
  placed,
  onPlaced,
}: {
  open: boolean;
  onClose: () => void;
  slug: string;
  lines: CartLine[];
  onLinesChange: (lines: CartLine[]) => void;
  currency: CurrencyCode;
  canAsap: boolean;
  canPreorder: boolean;
  timezone: string;
  today: string;
  opensAt: string | null;
  placed: PlacedOrder | null;
  onPlaced: (order: PlacedOrder) => void;
}) {
  const t = useTranslations("store");
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<CheckoutFormValues, unknown, CheckoutInput>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      customer_name: "",
      customer_phone: "",
      fulfilment: "pickup",
      address: "",
      notes: "",
      scheduled_for: "",
    },
  });
  const { register, handleSubmit, control, formState, setError, getValues, reset, setValue } = form;
  const fulfilment = useWatch({ control, name: "fulfilment" });
  const scheduledFor = useWatch({ control, name: "scheduled_for" });
  const canCheckout = canAsap || canPreorder;
  const total = cartTotalCents(lines);

  useEffect(() => {
    const saved = loadCustomer();
    if (saved.customer_name || saved.customer_phone) reset({ ...getValues(), ...saved });
  }, [reset, getValues]);

  const submit = handleSubmit(async () => {
    setServerError(null);
    const raw = getValues();
    if (!canAsap && !raw.scheduled_for) {
      setError("scheduled_for", { message: t("when.required") });
      return;
    }
    const result = await placeOrderAction(slug, raw, toOrderItems(lines));
    if (!result.ok) {
      for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
        setError(field as keyof CheckoutFormValues, { message });
      }
      setServerError(result.error);
      return;
    }
    try {
      localStorage.setItem(
        CUSTOMER_KEY,
        JSON.stringify({
          customer_name: raw.customer_name,
          customer_phone: raw.customer_phone,
          address: raw.address,
        }),
      );
    } catch {
      // storage unavailable: not important
    }
    onPlaced({
      orderNo: result.orderNo,
      statusUrl: result.statusUrl,
      message: result.message,
      waUrl: result.waUrl,
    });
    // Order is saved; now hand over to WhatsApp. The success panel stays as a fallback.
    setTimeout(() => window.location.assign(result.waUrl), 150);
  });

  if (placed) {
    return (
      <Sheet
        open={open}
        onClose={onClose}
        title={t("successTitle", { orderNo: placed.orderNo })}
        closeLabel={t("close")}
      >
        <SuccessPanel placed={placed} />
      </Sheet>
    );
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("cartTitle")}
      closeLabel={t("close")}
      footer={
        lines.length ? (
          <div className="grid gap-2">
            {!canCheckout ? (
              <Alert>
                {t("closedCheckout")}
                {opensAt ? ` ${opensAt}.` : ""}
              </Alert>
            ) : null}
            <Button
              type="submit"
              form="checkout-form"
              size="lg"
              variant="whatsapp"
              disabled={!canCheckout || formState.isSubmitting}
            >
              <MessageCircle />
              {formState.isSubmitting
                ? t("placing")
                : t("placeOrder", { total: formatMoney(total, currency) })}
            </Button>
          </div>
        ) : null
      }
    >
      {lines.length === 0 ? (
        <p className="py-6 text-center text-muted-foreground">{t("empty")}</p>
      ) : (
        <div className="grid grid-cols-1 gap-6">
          <ul className="divide-y" aria-label={t("cartTitle")}>
            {lines.map((line) => (
              <li key={line.key} className="grid gap-2 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">{line.name}</p>
                    {line.labels.map((l) => (
                      <p key={l} className="text-sm text-muted-foreground">
                        {l}
                      </p>
                    ))}
                  </div>
                  <p className="font-medium tabular-nums">
                    {formatMoney(line.unit_price_cents * line.quantity, currency)}
                  </p>
                </div>
                <div className="flex items-center justify-between">
                  <QuantityStepper
                    value={line.quantity}
                    label={t("quantityFor", { name: line.name })}
                    onChange={(n) => onLinesChange(setQuantity(lines, line.key, n))}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={t("removeItem", { name: line.name })}
                    onClick={() => onLinesChange(setQuantity(lines, line.key, 0))}
                  >
                    <Trash2 /> {t("remove")}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between border-t pt-3 text-lg font-semibold">
            <span>{t("total")}</span>
            <span data-testid="cart-total">{formatMoney(total, currency)}</span>
          </div>

          <form id="checkout-form" onSubmit={submit} noValidate className="grid grid-cols-1 gap-4">
            <h3 className="font-semibold">{t("yourDetails")}</h3>
            {serverError ? <Alert variant="destructive">{serverError}</Alert> : null}
            <Field id="customer_name" label={t("name")} error={formState.errors.customer_name?.message}>
              <Input autoComplete="name" {...register("customer_name")} />
            </Field>
            <Field
              id="customer_phone"
              label={t("phone")}
              hint={t("phoneHint")}
              error={formState.errors.customer_phone?.message}
            >
              <Input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="712 3456"
                {...register("customer_phone")}
              />
            </Field>
            {canCheckout ? (
              <WhenPicker
                slug={slug}
                timezone={timezone}
                today={today}
                canAsap={canAsap}
                canPreorder={canPreorder}
                value={scheduledFor || null}
                onChange={(v) => setValue("scheduled_for", v ?? "", { shouldValidate: false })}
                error={formState.errors.scheduled_for?.message}
              />
            ) : null}
            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-medium">{t("fulfilment")}</legend>
              <div className="grid grid-cols-2 gap-2">
                {(["pickup", "delivery"] as const).map((f) => (
                  <label
                    key={f}
                    className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 has-[:checked]:border-primary has-[:checked]:bg-secondary"
                  >
                    <input
                      type="radio"
                      value={f}
                      className="size-4 accent-[var(--primary)]"
                      {...register("fulfilment")}
                    />
                    {t(f)}
                  </label>
                ))}
              </div>
            </fieldset>
            {fulfilment === "delivery" ? (
              <>
                <Field id="address" label={t("address")} error={formState.errors.address?.message}>
                  <Textarea rows={2} autoComplete="street-address" {...register("address")} />
                </Field>
                <p className="-mt-2 text-xs text-muted-foreground">{t("deliveryNote")}</p>
              </>
            ) : null}
            <Field id="notes" label={t("notes")} hint={t("optional")} error={formState.errors.notes?.message}>
              <Textarea rows={2} placeholder={t("notesPlaceholder")} {...register("notes")} />
            </Field>
          </form>
        </div>
      )}
    </Sheet>
  );
}

function SuccessPanel({ placed }: { placed: PlacedOrder }) {
  const t = useTranslations("store");
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid grid-cols-1 gap-4" data-testid="order-success">
      <Alert variant="success">{t("successBody")}</Alert>
      <a
        href={placed.waUrl}
        className={buttonVariants({ variant: "whatsapp", size: "lg" })}
        data-testid="send-whatsapp"
      >
        <MessageCircle /> {t("openWhatsapp")}
      </a>
      <p className="text-sm text-muted-foreground">{t("fallbackHint")}</p>
      <pre
        className="max-h-64 overflow-auto rounded-md bg-muted p-3 text-sm whitespace-pre-wrap"
        data-testid="order-message"
      >
        {placed.message}
      </pre>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(placed.message);
              setCopied(true);
            } catch {
              window.prompt(t("copyMessage"), placed.message);
            }
          }}
        >
          {copied ? <Check /> : <Copy />} {copied ? t("copied") : t("copyMessage")}
        </Button>
        <a href={placed.statusUrl} className={buttonVariants({ variant: "outline" })}>
          <ExternalLink /> {t("viewStatus")}
        </a>
      </div>
    </div>
  );
}
