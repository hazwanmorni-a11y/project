"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Pencil, Plus } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { archiveServiceAction, saveServiceAction } from "@/lib/actions/schedule";
import { currencySymbol, formatMoney, type CurrencyCode } from "@/lib/money";
import type { z } from "zod";
import { serviceSchema, type ServiceFormValues } from "@/lib/validation/schedule";

type Service = {
  id: string;
  name: string;
  description: string | null;
  duration_minutes: number;
  buffer_minutes: number;
  price_cents: number;
  is_active: boolean;
};

function toForm(s: Service | null): ServiceFormValues {
  if (!s)
    return {
      id: null,
      name: "",
      description: "",
      duration_minutes: 30,
      buffer_minutes: 0,
      price: "",
      is_active: true,
    };
  return {
    id: s.id,
    name: s.name,
    description: s.description ?? "",
    duration_minutes: s.duration_minutes,
    buffer_minutes: s.buffer_minutes,
    price: (s.price_cents / 100).toFixed(2),
    is_active: s.is_active,
  };
}

export function ServicesManager({
  businessId,
  isOwner,
  currency,
  services,
}: {
  businessId: string;
  isOwner: boolean;
  currency: CurrencyCode;
  services: Service[];
}) {
  const t = useTranslations("services");
  const [editing, setEditing] = useState<Service | "new" | null>(null);

  return (
    <>
      <Card>
        <CardContent className="grid gap-2 pt-5">
          {services.length === 0 ? (
            <p className="py-4 text-center text-muted-foreground">{t("empty")}</p>
          ) : null}
          <ul className="divide-y">
            {services.map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-3" data-testid="service-row">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {s.name} {!s.is_active ? <Badge variant="muted">{t("hidden")}</Badge> : null}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t("minutes", { n: s.duration_minutes })}
                    {s.buffer_minutes ? ` + ${t("buffer", { n: s.buffer_minutes })}` : ""} ·{" "}
                    {formatMoney(s.price_cents, currency)}
                  </p>
                </div>
                {isOwner ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t("editLabel", { name: s.name })}
                    onClick={() => setEditing(s)}
                  >
                    <Pencil />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
          {isOwner ? (
            <Button variant="outline" onClick={() => setEditing("new")}>
              <Plus /> {t("add")}
            </Button>
          ) : null}
        </CardContent>
      </Card>
      <Sheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? t("newTitle") : t("editTitle")}
        closeLabel={t("close")}
      >
        {editing !== null ? (
          <ServiceForm
            key={editing === "new" ? "new" : editing.id}
            businessId={businessId}
            currency={currency}
            initial={toForm(editing === "new" ? null : editing)}
            onDone={() => setEditing(null)}
          />
        ) : null}
      </Sheet>
    </>
  );
}

function ServiceForm({
  businessId,
  currency,
  initial,
  onDone,
}: {
  businessId: string;
  currency: CurrencyCode;
  initial: ServiceFormValues;
  onDone: () => void;
}) {
  const t = useTranslations("services");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<ServiceFormValues, unknown, z.output<typeof serviceSchema>>({
    resolver: zodResolver(serviceSchema),
    defaultValues: initial,
  });
  const { register, handleSubmit, formState, getValues } = form;
  const errors = formState.errors;

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={handleSubmit(async () => {
        setError(null);
        const r = await saveServiceAction(businessId, getValues());
        if (!r.ok) return setError(r.error);
        router.refresh();
        onDone();
      })}
    >
      {error ? <Alert variant="destructive">{error}</Alert> : null}
      <Field id="svc-name" label={t("name")} error={errors.name?.message}>
        <Input placeholder={t("namePlaceholder")} {...register("name")} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="svc-duration" label={t("duration")} error={errors.duration_minutes?.message}>
          <Input type="number" inputMode="numeric" min={5} step={5} {...register("duration_minutes")} />
        </Field>
        <Field
          id="svc-buffer"
          label={t("bufferLabel")}
          hint={t("bufferHint")}
          error={errors.buffer_minutes?.message}
        >
          <Input type="number" inputMode="numeric" min={0} step={5} {...register("buffer_minutes")} />
        </Field>
      </div>
      <Field
        id="svc-price"
        label={t("price", { symbol: currencySymbol(currency) })}
        error={errors.price?.message}
      >
        <Input inputMode="decimal" placeholder="8.00" {...register("price")} />
      </Field>
      <Field id="svc-desc" label={t("description")} hint={t("optional")}>
        <Textarea rows={2} {...register("description")} />
      </Field>
      <label className="flex items-center gap-2">
        <input type="checkbox" className="size-4 accent-[var(--primary)]" {...register("is_active")} />
        {t("active")}
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={formState.isSubmitting}>
          {t("save")}
        </Button>
        {initial.id ? (
          <Button
            variant="outline"
            onClick={async () => {
              if (!window.confirm(t("archiveConfirm"))) return;
              const r = await archiveServiceAction(businessId, initial.id!);
              if (!r.ok) return setError(r.error);
              router.refresh();
              onDone();
            }}
          >
            {t("archive")}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
