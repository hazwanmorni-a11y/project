"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Check, Copy, ExternalLink, MessageCircle } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createBookingAction } from "@/lib/actions/bookings";
import type { PublicService, PublicStaff } from "@/lib/bookings/types";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import { formatSlot } from "@/lib/schedule/dates";
import { cn } from "@/lib/utils";
import { customerDetailsSchema, type CustomerDetailsValues } from "@/lib/validation/schedule";
import { TimeSlots } from "./time-slots";

type Done = { bookingNo: string; manageUrl: string; message: string; waUrl: string };

export function BookingFlow({
  slug,
  currency,
  timezone,
  today,
  horizonDays,
  services,
  staff,
}: {
  slug: string;
  currency: CurrencyCode;
  timezone: string;
  today: string;
  horizonDays: number;
  services: PublicService[];
  staff: PublicStaff[];
}) {
  const t = useTranslations("booking");
  const [serviceId, setServiceId] = useState<string | null>(services.length === 1 ? services[0].id : null);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [copied, setCopied] = useState(false);
  const service = services.find((s) => s.id === serviceId) ?? null;
  const form = useForm<CustomerDetailsValues>({
    resolver: zodResolver(customerDetailsSchema),
    defaultValues: { customer_name: "", customer_phone: "", notes: "" },
  });

  if (done) {
    return (
      <div className="grid gap-4" data-testid="booking-success">
        <Alert variant="success">{t("success", { bookingNo: done.bookingNo })}</Alert>
        <a href={done.waUrl} className={buttonVariants({ variant: "whatsapp", size: "lg" })}>
          <MessageCircle /> {t("sendWhatsapp")}
        </a>
        <p className="text-sm text-muted-foreground">{t("fallbackHint")}</p>
        <pre className="rounded-md bg-muted p-3 text-sm whitespace-pre-wrap" data-testid="booking-message">
          {done.message}
        </pre>
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(done.message);
                setCopied(true);
              } catch {
                window.prompt(t("copy"), done.message);
              }
            }}
          >
            {copied ? <Check /> : <Copy />} {copied ? t("copied") : t("copy")}
          </Button>
          <a href={done.manageUrl} className={buttonVariants({ variant: "outline" })}>
            <ExternalLink /> {t("manage")}
          </a>
        </div>
      </div>
    );
  }

  const submit = form.handleSubmit(async () => {
    if (!service || !start) return;
    setError(null);
    const result = await createBookingAction(slug, {
      ...form.getValues(),
      service_id: service.id,
      member_id: memberId,
      start_at: start,
    });
    if (!result.ok) {
      setError(result.error);
      if (result.error && /taken/i.test(result.error)) setStart(null);
      return;
    }
    setDone(result);
    setTimeout(() => window.location.assign(result.waUrl), 150);
  });

  return (
    <div className="grid grid-cols-1 gap-6">
      <section className="grid gap-2" aria-labelledby="step-service">
        <h2 id="step-service" className="font-semibold">
          1. {t("chooseService")}
        </h2>
        <div className="grid gap-2" role="radiogroup" aria-labelledby="step-service">
          {services.map((s) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={s.id === serviceId}
              onClick={() => {
                setServiceId(s.id);
                setStart(null);
              }}
              className={cn(
                "flex items-center justify-between gap-3 rounded-xl border p-3 text-left",
                s.id === serviceId ? "border-primary bg-secondary" : "hover:bg-accent",
              )}
            >
              <span className="min-w-0">
                <span className="block font-medium">{s.name}</span>
                <span className="text-sm text-muted-foreground">
                  {t("minutes", { n: s.duration_minutes })}
                  {s.description ? ` · ${s.description}` : ""}
                </span>
              </span>
              <span className="shrink-0 font-semibold">{formatMoney(s.price_cents, currency)}</span>
            </button>
          ))}
        </div>
      </section>

      {service ? (
        <section className="grid gap-2" aria-labelledby="step-staff">
          <h2 id="step-staff" className="font-semibold">
            2. {t("chooseStaff")}
          </h2>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby="step-staff">
            {[{ id: null, name: t("anyone") }, ...staff].map((m) => (
              <button
                key={m.id ?? "any"}
                type="button"
                role="radio"
                aria-checked={m.id === memberId}
                onClick={() => {
                  setMemberId(m.id);
                  setStart(null);
                }}
                className={cn(
                  "h-10 rounded-full border px-4 text-sm font-medium",
                  m.id === memberId ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent",
                )}
              >
                {m.name}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {service ? (
        <section className="grid gap-2" aria-labelledby="step-time">
          <h2 id="step-time" className="font-semibold">
            3. {t("chooseTime")}
          </h2>
          <TimeSlots
            slug={slug}
            serviceId={service.id}
            memberId={memberId}
            timezone={timezone}
            today={today}
            horizonDays={horizonDays}
            value={start}
            onChange={setStart}
          />
        </section>
      ) : null}

      {service && start ? (
        <Card>
          <CardContent className="pt-5">
            <form onSubmit={submit} noValidate className="grid gap-4">
              <h2 className="font-semibold">4. {t("yourDetails")}</h2>
              <p className="rounded-md bg-muted p-3 text-sm" data-testid="booking-summary">
                {service.name} · {formatSlot(start, timezone)} · {formatMoney(service.price_cents, currency)}
              </p>
              {error ? <Alert variant="destructive">{error}</Alert> : null}
              <Field
                id="customer_name"
                label={t("name")}
                error={form.formState.errors.customer_name?.message}
              >
                <Input autoComplete="name" {...form.register("customer_name")} />
              </Field>
              <Field
                id="customer_phone"
                label={t("phone")}
                hint={t("phoneHint")}
                error={form.formState.errors.customer_phone?.message}
              >
                <Input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="712 3456"
                  {...form.register("customer_phone")}
                />
              </Field>
              <Field id="notes" label={t("notes")} hint={t("optional")}>
                <Textarea rows={2} {...form.register("notes")} />
              </Field>
              <Button type="submit" size="lg" variant="whatsapp" disabled={form.formState.isSubmitting}>
                <MessageCircle /> {form.formState.isSubmitting ? t("booking") : t("confirm")}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
