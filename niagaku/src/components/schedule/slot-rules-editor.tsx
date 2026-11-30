"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { z } from "zod";
import { Plus, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { saveSlotRulesAction } from "@/lib/actions/schedule";
import { isoToWeekday } from "@/lib/schedule/dates";
import { slotRuleSchema, type SlotRuleInput } from "@/lib/validation/schedule";
import { cn } from "@/lib/utils";

export type RuleRow = {
  weekday: number;
  start_time: string;
  end_time: string;
  slot_minutes: number;
  max_orders_per_slot: number;
  lead_minutes: number;
  cutoff_time: string | null;
  cutoff_days_before: number;
};

const formSchema = z.object({ rules: z.array(slotRuleSchema).max(50) });
type FormValues = { rules: SlotRuleInput[] };

const NEW_RULE: SlotRuleInput = {
  weekdays: [1, 2, 3, 4, 6, 7],
  start_time: "11:00",
  end_time: "14:00",
  slot_minutes: 30,
  max_orders_per_slot: 10,
  lead_minutes: 30,
  cutoff_time: "",
  cutoff_days_before: 0,
};

export function SlotRulesEditor({ businessId, initial }: { businessId: string; initial: SlotRuleInput[] }) {
  const t = useTranslations("schedule.slots");
  const th = useTranslations("hours");
  const router = useRouter();
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const form = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: { rules: initial } });
  const { register, control, handleSubmit, formState, getValues } = form;
  const rules = useFieldArray({ control, name: "rules" });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={handleSubmit(async () => {
            const r = await saveSlotRulesAction(businessId, getValues().rules);
            setStatus(r.ok ? { ok: true, text: t("saved") } : { ok: false, text: r.error });
            if (r.ok) router.refresh();
          })}
        >
          {rules.fields.length === 0 ? <p className="text-sm text-muted-foreground">{t("none")}</p> : null}
          {rules.fields.map((rule, i) => {
            const e = formState.errors.rules?.[i];
            return (
              <fieldset key={rule.id} className="grid gap-3 rounded-lg border p-4" data-testid="slot-rule">
                <legend className="px-1 text-sm font-medium">{t("ruleN", { n: i + 1 })}</legend>
                <Controller
                  control={control}
                  name={`rules.${i}.weekdays`}
                  render={({ field }) => (
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("days")}>
                      {[1, 2, 3, 4, 5, 6, 7].map((d) => {
                        const on = (field.value as number[]).includes(d);
                        return (
                          <button
                            key={d}
                            type="button"
                            aria-pressed={on}
                            onClick={() =>
                              field.onChange(
                                on
                                  ? (field.value as number[]).filter((x) => x !== d)
                                  : [...(field.value as number[]), d],
                              )
                            }
                            className={cn(
                              "h-9 rounded-full border px-3 text-sm",
                              on ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent",
                            )}
                          >
                            {th(`days.${isoToWeekday(d)}`).slice(0, 3)}
                          </button>
                        );
                      })}
                    </div>
                  )}
                />
                {e?.weekdays ? <p className="text-sm text-destructive">{e.weekdays.message}</p> : null}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <Field id={`r${i}-start`} label={t("from")} error={e?.start_time?.message}>
                    <Input type="time" {...register(`rules.${i}.start_time`)} />
                  </Field>
                  <Field id={`r${i}-end`} label={t("to")} error={e?.end_time?.message}>
                    <Input type="time" {...register(`rules.${i}.end_time`)} />
                  </Field>
                  <Field id={`r${i}-len`} label={t("every")} error={e?.slot_minutes?.message}>
                    <Select {...register(`rules.${i}.slot_minutes`)}>
                      {[15, 20, 30, 45, 60, 90, 120].map((n) => (
                        <option key={n} value={n}>
                          {t("minutesN", { n })}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field id={`r${i}-cap`} label={t("capacity")} error={e?.max_orders_per_slot?.message}>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      {...register(`rules.${i}.max_orders_per_slot`)}
                    />
                  </Field>
                  <Field
                    id={`r${i}-lead`}
                    label={t("lead")}
                    hint={t("leadHint")}
                    error={e?.lead_minutes?.message}
                  >
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      {...register(`rules.${i}.lead_minutes`)}
                    />
                  </Field>
                  <Field
                    id={`r${i}-cutoff`}
                    label={t("cutoff")}
                    hint={t("cutoffHint")}
                    error={e?.cutoff_time?.message}
                  >
                    <Input type="time" {...register(`rules.${i}.cutoff_time`)} />
                  </Field>
                </div>
                <Field id={`r${i}-cutoffday`} label={t("cutoffDay")}>
                  <Select {...register(`rules.${i}.cutoff_days_before`)}>
                    <option value={0}>{t("sameDay")}</option>
                    <option value={1}>{t("dayBefore")}</option>
                  </Select>
                </Field>
                <Button
                  variant="ghost"
                  size="sm"
                  className="justify-self-start"
                  onClick={() => rules.remove(i)}
                >
                  <Trash2 /> {t("remove")}
                </Button>
              </fieldset>
            );
          })}
          <Button variant="outline" onClick={() => rules.append({ ...NEW_RULE })}>
            <Plus /> {t("add")}
          </Button>
          {status ? <Alert variant={status.ok ? "success" : "destructive"}>{status.text}</Alert> : null}
          <Button type="submit" className="sm:w-fit" disabled={formState.isSubmitting}>
            {t("save")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
