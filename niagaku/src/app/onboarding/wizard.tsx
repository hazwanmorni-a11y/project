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
import { checkSlugAction, createBusinessAction } from "@/lib/actions/business";
import { defaultHours } from "@/lib/hours";
import { CURRENCIES } from "@/lib/money";
import { slugify } from "@/lib/slug";
import {
  BUSINESS_CATEGORIES,
  businessInputSchema,
  type BusinessFormValues,
  type BusinessInput,
} from "@/lib/validation/business";

const STEPS = [
  { key: "basics", fields: ["name", "slug", "category"] },
  { key: "contact", fields: ["whatsapp_number", "address"] },
  { key: "hours", fields: ["currency", "opening_hours"] },
  { key: "logo", fields: [] },
] as const;

export function OnboardingWizard() {
  const t = useTranslations("onboarding");
  const tc = useTranslations("categories");
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [slugTouched, setSlugTouched] = useState(false);
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const form = useForm<BusinessFormValues, unknown, BusinessInput>({
    resolver: zodResolver(businessInputSchema),
    mode: "onTouched",
    defaultValues: {
      name: "",
      slug: "",
      category: undefined as unknown as BusinessFormValues["category"],
      whatsapp_number: "",
      address: "",
      currency: "BND",
      timezone: "Asia/Brunei",
      opening_hours: defaultHours(),
      is_public: true,
    },
  });
  const { register, formState, control, setValue, trigger, setError, handleSubmit } = form;
  const errors = formState.errors;
  const current = STEPS[step];

  async function next() {
    setFormError(null);
    const ok = await trigger(current.fields as unknown as (keyof BusinessFormValues)[]);
    if (!ok) return;
    if (current.key === "basics") {
      setBusy(true);
      const result = await checkSlugAction(form.getValues("slug"));
      setBusy(false);
      if (!result.ok) return setError("slug", { message: result.fieldErrors?.slug ?? result.error });
      if (!result.available) return setError("slug", { message: t("slugTaken") });
    }
    setStep((s) => s + 1);
  }

  const create = handleSubmit(async (values) => {
    setFormError(null);
    setBusy(true);
    const result = await createBusinessAction(values);
    setBusy(false);
    if (!result.ok) {
      for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
        setError(field as keyof BusinessFormValues, { message });
      }
      const firstBadStep = STEPS.findIndex((st) =>
        (st.fields as readonly string[]).some(
          (f) => result.fieldErrors?.[f] || result.fieldErrors?.[`${f}.`],
        ),
      );
      if (firstBadStep >= 0 && firstBadStep < step) setStep(firstBadStep);
      setFormError(result.error);
      return;
    }
    setBusinessId(result.id);
    setStep(3);
  });

  const finish = () => {
    if (!businessId) return;
    router.push(`/app/${businessId}`);
    router.refresh();
  };

  return (
    <Card>
      <CardHeader>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {t("stepOf", { step: step + 1, total: STEPS.length })}
        </p>
        <ol className="grid grid-cols-4 gap-1" aria-hidden>
          {STEPS.map((s, i) => (
            <li key={s.key} className={`h-1.5 rounded-full ${i <= step ? "bg-primary" : "bg-muted"}`} />
          ))}
        </ol>
        <CardTitle>{t(`steps.${current.key}`)}</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          noValidate
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (step < 2) void next();
            else if (step === 2) void create();
          }}
        >
          {formError ? <Alert variant="destructive">{formError}</Alert> : null}

          {current.key === "basics" ? (
            <>
              <Field id="name" label={t("nameLabel")} error={errors.name?.message}>
                <Input
                  autoComplete="organization"
                  placeholder="Warung Demo"
                  {...register("name", {
                    onChange: (e) => {
                      if (!slugTouched) setValue("slug", slugify(e.target.value));
                    },
                  })}
                />
              </Field>
              <Field id="slug" label={t("slugLabel")} hint={t("slugHint")} error={errors.slug?.message}>
                <Input
                  autoCapitalize="none"
                  spellCheck={false}
                  {...register("slug", { onChange: () => setSlugTouched(true) })}
                />
              </Field>
              <Field id="category" label={t("categoryLabel")} error={errors.category?.message}>
                <Select defaultValue="" {...register("category")}>
                  <option value="" disabled>
                    {t("categoryPlaceholder")}
                  </option>
                  {BUSINESS_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {tc(c)}
                    </option>
                  ))}
                </Select>
              </Field>
            </>
          ) : null}

          {current.key === "contact" ? (
            <>
              <Field
                id="whatsapp_number"
                label={t("whatsappLabel")}
                hint={t("whatsappHint")}
                error={errors.whatsapp_number?.message}
              >
                <Input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="712 3456"
                  {...register("whatsapp_number")}
                />
              </Field>
              <Field
                id="address"
                label={t("addressLabel")}
                hint={t("optional")}
                error={errors.address?.message}
              >
                <Input
                  autoComplete="street-address"
                  placeholder="Jalan Pretty, Kuala Belait"
                  {...register("address")}
                />
              </Field>
            </>
          ) : null}

          {current.key === "hours" ? (
            <>
              <Field id="currency" label={t("currencyLabel")} error={errors.currency?.message}>
                <Select {...register("currency")}>
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {t(`currency.${c}`)}
                    </option>
                  ))}
                </Select>
              </Field>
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
            </>
          ) : null}

          {current.key === "logo" && businessId ? (
            <>
              <Alert variant="success">{t("created")}</Alert>
              <LogoUploader businessId={businessId} currentUrl={null} />
            </>
          ) : null}

          <div className="flex gap-3">
            {step > 0 && step < 3 ? (
              <Button variant="outline" onClick={() => setStep((s) => s - 1)} disabled={busy}>
                {t("back")}
              </Button>
            ) : null}
            {step < 2 ? (
              <Button type="submit" className="flex-1" disabled={busy}>
                {t("next")}
              </Button>
            ) : null}
            {step === 2 ? (
              <Button type="submit" className="flex-1" disabled={busy}>
                {busy ? t("creating") : t("create")}
              </Button>
            ) : null}
            {step === 3 ? (
              <Button className="flex-1" onClick={finish}>
                {t("finish")}
              </Button>
            ) : null}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
