"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { HoursEditor } from "@/components/business/hours-editor";
import { LogoUploader } from "@/components/business/logo-uploader";
import { updateBusinessAction } from "@/lib/actions/business";
import { CURRENCIES } from "@/lib/money";
import { formatPhoneForDisplay } from "@/lib/phone";
import {
  BUSINESS_CATEGORIES,
  businessInputSchema,
  type BusinessFormValues,
  type BusinessInput,
} from "@/lib/validation/business";

export function BusinessForm({
  businessId,
  initial,
  logoUrl,
  readOnly,
}: {
  businessId: string;
  initial: BusinessFormValues;
  logoUrl: string | null;
  readOnly: boolean;
}) {
  const t = useTranslations("onboarding");
  const ts = useTranslations("settings.business");
  const tc = useTranslations("categories");
  const router = useRouter();
  const [status, setStatus] = useState<{ kind: "success" | "error"; message: string } | null>(null);

  const form = useForm<BusinessFormValues, unknown, BusinessInput>({
    resolver: zodResolver(businessInputSchema),
    defaultValues: { ...initial, whatsapp_number: formatPhoneForDisplay(initial.whatsapp_number) },
  });
  const { register, control, handleSubmit, setError, formState } = form;
  const errors = formState.errors;

  const onSubmit = handleSubmit(async () => {
    setStatus(null);
    const result = await updateBusinessAction(businessId, form.getValues());
    if (!result.ok) {
      for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
        setError(field as keyof BusinessFormValues, { message });
      }
      setStatus({ kind: "error", message: result.error });
      return;
    }
    setStatus({ kind: "success", message: ts("saved") });
    router.refresh();
  });

  return (
    <div className="grid grid-cols-1 gap-6">
      {!readOnly ? (
        <Card>
          <CardHeader>
            <CardTitle>{ts("logo")}</CardTitle>
          </CardHeader>
          <CardContent>
            <LogoUploader businessId={businessId} currentUrl={logoUrl} onUploaded={() => router.refresh()} />
          </CardContent>
        </Card>
      ) : null}
      <form onSubmit={onSubmit} noValidate>
        <fieldset disabled={readOnly || formState.isSubmitting} className="grid grid-cols-1 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>{ts("details")}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-5">
              <Field id="name" label={t("nameLabel")} error={errors.name?.message}>
                <Input {...register("name")} />
              </Field>
              <Field id="slug" label={t("slugLabel")} hint={ts("slugWarning")} error={errors.slug?.message}>
                <Input autoCapitalize="none" spellCheck={false} {...register("slug")} />
              </Field>
              <Field id="category" label={t("categoryLabel")} error={errors.category?.message}>
                <Select {...register("category")}>
                  {BUSINESS_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {tc(c)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                id="whatsapp_number"
                label={t("whatsappLabel")}
                hint={t("whatsappHint")}
                error={errors.whatsapp_number?.message}
              >
                <Input type="tel" inputMode="tel" {...register("whatsapp_number")} />
              </Field>
              <Field
                id="address"
                label={t("addressLabel")}
                hint={t("optional")}
                error={errors.address?.message}
              >
                <Input {...register("address")} />
              </Field>
              <Field id="currency" label={t("currencyLabel")} error={errors.currency?.message}>
                <Select {...register("currency")}>
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {t(`currency.${c}`)}
                    </option>
                  ))}
                </Select>
              </Field>
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1 size-4 accent-[var(--primary)]"
                  {...register("is_public")}
                />
                <span>
                  <span className="block font-medium">{ts("publicLabel")}</span>
                  <span className="text-sm text-muted-foreground">{ts("publicHint")}</span>
                </span>
              </label>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{ts("hours")}</CardTitle>
            </CardHeader>
            <CardContent>
              <Controller
                control={control}
                name="opening_hours"
                render={({ field, fieldState }) => (
                  <HoursEditor
                    value={field.value as BusinessInput["opening_hours"]}
                    onChange={field.onChange}
                    error={fieldState.error ? t("hoursInvalid") : undefined}
                  />
                )}
              />
            </CardContent>
          </Card>
          {status ? (
            <Alert variant={status.kind === "error" ? "destructive" : "success"}>{status.message}</Alert>
          ) : null}
          {!readOnly ? (
            <Button type="submit" size="lg" className="sm:w-fit">
              {formState.isSubmitting ? ts("saving") : ts("save")}
            </Button>
          ) : null}
        </fieldset>
      </form>
    </div>
  );
}
