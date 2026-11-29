"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Controller,
  useFieldArray,
  useForm,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Archive, Plus, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { archiveProductAction, saveProductAction } from "@/lib/actions/catalog";
import { currencySymbol, type CurrencyCode } from "@/lib/money";
import { slugify } from "@/lib/slug";
import { productSchema, type ProductFormValues, type ProductInput } from "@/lib/validation/product";
import { ProductImageInput } from "./product-image";

function newChoiceId(label: string) {
  return `${slugify(label).slice(0, 24) || "choice"}-${Math.random().toString(36).slice(2, 7)}`;
}

export function ProductForm({
  businessId,
  currency,
  categories,
  initial,
}: {
  businessId: string;
  currency: CurrencyCode;
  categories: { id: string; name: string }[];
  initial: ProductFormValues;
}) {
  const t = useTranslations("products.form");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<ProductFormValues, unknown, ProductInput>({
    resolver: zodResolver(productSchema),
    defaultValues: initial,
  });
  const { register, control, handleSubmit, formState, getValues, setError: setFieldError } = form;
  const groups = useFieldArray({ control, name: "options" });
  const errors = formState.errors;
  const isNew = !initial.id;

  const onSubmit = handleSubmit(async () => {
    setError(null);
    const result = await saveProductAction(businessId, getValues());
    if (!result.ok) {
      for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
        setFieldError(field as keyof ProductFormValues, { message });
      }
      setError(result.error);
      return;
    }
    router.push(`/app/${businessId}/products`);
    router.refresh();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid grid-cols-1 gap-6">
      <Card>
        <CardContent className="grid gap-5 pt-5">
          <Field id="name" label={t("name")} error={errors.name?.message}>
            <Input placeholder="Nasi Katok Ayam" {...register("name")} />
          </Field>
          <Field
            id="price"
            label={t("price", { symbol: currencySymbol(currency) })}
            error={errors.price?.message}
          >
            <Input inputMode="decimal" placeholder="1.50" {...register("price")} />
          </Field>
          <Field id="category_id" label={t("category")}>
            <Select {...register("category_id")}>
              <option value="">{t("noCategory")}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            id="description"
            label={t("description")}
            hint={t("optional")}
            error={errors.description?.message}
          >
            <Textarea rows={2} {...register("description")} />
          </Field>
          <Controller
            control={control}
            name="image_url"
            render={({ field }) => (
              <ProductImageInput
                businessId={businessId}
                value={field.value ?? null}
                onChange={field.onChange}
              />
            )}
          />
          <Field
            id="daily_limit"
            label={t("dailyLimit")}
            hint={t("dailyLimitHint")}
            error={errors.daily_limit?.message}
          >
            <Input type="number" inputMode="numeric" min={1} {...register("daily_limit")} />
          </Field>
          <label className="flex items-center gap-3">
            <input type="checkbox" className="size-4 accent-[var(--primary)]" {...register("is_available")} />
            <span className="font-medium">{t("available")}</span>
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("options")}</CardTitle>
          <CardDescription>{t("optionsHint")}</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4">
          {groups.fields.map((group, gi) => (
            <OptionGroupEditor
              key={group.id}
              index={gi}
              control={control}
              register={register}
              errors={errors.options?.[gi]}
              onRemove={() => groups.remove(gi)}
            />
          ))}
          <Button
            variant="outline"
            onClick={() =>
              groups.append({
                group_name: "",
                required: false,
                max_choices: 1,
                choices: [{ id: newChoiceId("choice"), label: "", price_delta: "0" }],
              })
            }
            disabled={groups.fields.length >= 10}
          >
            <Plus /> {t("addGroup")}
          </Button>
        </CardContent>
      </Card>

      {error ? <Alert variant="destructive">{error}</Alert> : null}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? t("saving") : isNew ? t("create") : t("save")}
        </Button>
        {!isNew ? (
          <Button
            variant="outline"
            size="lg"
            onClick={async () => {
              if (!window.confirm(t("archiveConfirm"))) return;
              const r = await archiveProductAction(businessId, initial.id!);
              if (!r.ok) return setError(r.error);
              router.push(`/app/${businessId}/products`);
              router.refresh();
            }}
          >
            <Archive /> {t("archive")}
          </Button>
        ) : null}
      </div>
    </form>
  );
}

type GroupErrors = NonNullable<NonNullable<FieldErrors<ProductFormValues>["options"]>[number]>;

function OptionGroupEditor({
  index,
  control,
  register,
  errors,
  onRemove,
}: {
  index: number;
  control: Control<ProductFormValues, unknown, ProductInput>;
  register: UseFormRegister<ProductFormValues>;
  errors?: GroupErrors;
  onRemove: () => void;
}) {
  const t = useTranslations("products.form");
  const choices = useFieldArray({ control, name: `options.${index}.choices` });
  const prefix = `options-${index}`;
  return (
    <fieldset className="grid gap-3 rounded-lg border p-4">
      <legend className="px-1 text-sm font-medium">{t("groupN", { n: index + 1 })}</legend>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <Field id={`${prefix}-name`} label={t("groupName")} error={errors?.group_name?.message}>
          <Input placeholder={t("groupPlaceholder")} {...register(`options.${index}.group_name`)} />
        </Field>
        <Field id={`${prefix}-max`} label={t("maxChoices")} error={errors?.max_choices?.message}>
          <Input
            type="number"
            min={1}
            max={20}
            className="sm:w-24"
            {...register(`options.${index}.max_choices`)}
          />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-[var(--primary)]"
          {...register(`options.${index}.required`)}
        />
        {t("required")}
      </label>
      <div className="grid gap-2">
        <span className="text-sm font-medium">{t("choices")}</span>
        {choices.fields.map((choice, ci) => (
          <div key={choice.id} className="grid grid-cols-[1fr_6.5rem_auto] items-start gap-2">
            <div>
              <label className="sr-only" htmlFor={`${prefix}-c${ci}-label`}>
                {t("choiceLabel", { n: ci + 1 })}
              </label>
              <Input
                id={`${prefix}-c${ci}-label`}
                placeholder={t("choicePlaceholder")}
                aria-invalid={errors?.choices?.[ci]?.label ? true : undefined}
                {...register(`options.${index}.choices.${ci}.label`)}
              />
            </div>
            <div>
              <label className="sr-only" htmlFor={`${prefix}-c${ci}-delta`}>
                {t("choiceDelta", { n: ci + 1 })}
              </label>
              <Input
                id={`${prefix}-c${ci}-delta`}
                inputMode="decimal"
                placeholder="+0.50"
                aria-invalid={errors?.choices?.[ci]?.price_delta ? true : undefined}
                {...register(`options.${index}.choices.${ci}.price_delta`)}
              />
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("removeChoice", { n: ci + 1 })}
              onClick={() => choices.remove(ci)}
              disabled={choices.fields.length <= 1}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        {errors?.choices?.message || errors?.choices?.root?.message ? (
          <p className="text-sm text-destructive">{errors.choices.message ?? errors.choices.root?.message}</p>
        ) : null}
        <p className="text-xs text-muted-foreground">{t("deltaHint")}</p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => choices.append({ id: newChoiceId("choice"), label: "", price_delta: "0" })}
            disabled={choices.fields.length >= 20}
          >
            <Plus /> {t("addChoice")}
          </Button>
          <Button variant="ghost" size="sm" onClick={onRemove}>
            <Trash2 /> {t("removeGroup")}
          </Button>
        </div>
      </div>
    </fieldset>
  );
}
