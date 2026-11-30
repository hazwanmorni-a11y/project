"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { saveScheduleSettingsAction } from "@/lib/actions/schedule";
import { BOOKING_STEPS, BUSINESS_MODES, scheduleSettingsSchema } from "@/lib/validation/schedule";
import type { z } from "zod";

type Values = z.input<typeof scheduleSettingsSchema>;

export function ScheduleSettingsForm({ businessId, initial }: { businessId: string; initial: Values }) {
  const t = useTranslations("schedule.settings");
  const router = useRouter();
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(scheduleSettingsSchema), defaultValues: initial });
  const { register, handleSubmit, formState, getValues, control } = form;
  const mode = useWatch({ control, name: "mode" });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          noValidate
          className="grid gap-5"
          onSubmit={handleSubmit(async () => {
            const r = await saveScheduleSettingsAction(businessId, getValues());
            setStatus(r.ok ? { ok: true, text: t("saved") } : { ok: false, text: r.error });
            if (r.ok) router.refresh();
          })}
        >
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">{t("mode")}</legend>
            {BUSINESS_MODES.map((m) => (
              <label
                key={m}
                className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-[:checked]:border-primary has-[:checked]:bg-secondary"
              >
                <input
                  type="radio"
                  value={m}
                  className="mt-1 size-4 accent-[var(--primary)]"
                  {...register("mode")}
                />
                <span>
                  <span className="block font-medium">{t(`modes.${m}.title`)}</span>
                  <span className="text-sm text-muted-foreground">{t(`modes.${m}.hint`)}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {mode !== "appointments" ? (
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                className="mt-1 size-4 accent-[var(--primary)]"
                {...register("allow_asap")}
              />
              <span>
                <span className="block font-medium">{t("asap")}</span>
                <span className="text-sm text-muted-foreground">{t("asapHint")}</span>
              </span>
            </label>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="step" label={t("step")} hint={t("stepHint")}>
              <Select {...register("booking_step_minutes")}>
                {BOOKING_STEPS.map((n) => (
                  <option key={n} value={n}>
                    {t("minutesN", { n })}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              id="lead"
              label={t("lead")}
              hint={t("leadHint")}
              error={formState.errors.booking_lead_minutes?.message}
            >
              <Input type="number" inputMode="numeric" min={0} {...register("booking_lead_minutes")} />
            </Field>
            <Field
              id="horizon"
              label={t("horizon")}
              hint={t("horizonHint")}
              error={formState.errors.booking_horizon_days?.message}
            >
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={90}
                {...register("booking_horizon_days")}
              />
            </Field>
            <Field
              id="cutoff"
              label={t("cutoff")}
              hint={t("cutoffHint")}
              error={formState.errors.booking_change_cutoff_minutes?.message}
            >
              <Input
                type="number"
                inputMode="numeric"
                min={0}
                {...register("booking_change_cutoff_minutes")}
              />
            </Field>
          </div>
          {mode !== "orders" ? (
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                className="mt-1 size-4 accent-[var(--primary)]"
                {...register("auto_confirm_bookings")}
              />
              <span>
                <span className="block font-medium">{t("autoConfirm")}</span>
                <span className="text-sm text-muted-foreground">{t("autoConfirmHint")}</span>
              </span>
            </label>
          ) : null}
          {status ? <Alert variant={status.ok ? "success" : "destructive"}>{status.text}</Alert> : null}
          <Button type="submit" className="sm:w-fit" disabled={formState.isSubmitting}>
            {t("save")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
