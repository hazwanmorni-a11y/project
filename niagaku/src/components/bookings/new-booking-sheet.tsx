"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { createBookingAdminAction } from "@/lib/actions/bookings";
import { adminBookingSchema, type AdminBookingValues } from "@/lib/validation/schedule";

export function NewBookingSheet({
  open,
  onClose,
  businessId,
  date,
  services,
  members,
}: {
  open: boolean;
  onClose: () => void;
  businessId: string;
  date: string;
  services: { id: string; name: string; duration_minutes: number }[];
  members: { id: string; name: string }[];
}) {
  const t = useTranslations("calendar.new");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<AdminBookingValues>({
    resolver: zodResolver(adminBookingSchema),
    defaultValues: {
      service_id: services[0]?.id ?? "",
      member_id: members[0]?.id ?? "",
      date,
      time: "10:00",
      customer_name: "",
      customer_phone: "",
      notes: "",
    },
  });
  const { register, handleSubmit, formState, getValues, reset } = form;
  const e = formState.errors;

  return (
    <Sheet open={open} onClose={onClose} title={t("title")} closeLabel={t("close")}>
      <form
        noValidate
        className="grid gap-4"
        onSubmit={handleSubmit(async () => {
          setError(null);
          const r = await createBookingAdminAction(businessId, getValues());
          if (!r.ok) return setError(r.error);
          reset();
          router.refresh();
          onClose();
        })}
      >
        {error ? <Alert variant="destructive">{error}</Alert> : null}
        <Field id="nb-service" label={t("service")} error={e.service_id?.message}>
          <Select {...register("service_id")}>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.duration_minutes} min)
              </option>
            ))}
          </Select>
        </Field>
        <Field id="nb-member" label={t("member")} error={e.member_id?.message}>
          <Select {...register("member_id")}>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id="nb-date" label={t("date")} error={e.date?.message}>
            <Input type="date" {...register("date")} />
          </Field>
          <Field id="nb-time" label={t("time")} error={e.time?.message}>
            <Input type="time" step={300} {...register("time")} />
          </Field>
        </div>
        <Field id="nb-name" label={t("name")} error={e.customer_name?.message}>
          <Input {...register("customer_name")} />
        </Field>
        <Field id="nb-phone" label={t("phone")} error={e.customer_phone?.message}>
          <Input type="tel" inputMode="tel" placeholder="712 3456" {...register("customer_phone")} />
        </Field>
        <Field id="nb-notes" label={t("notes")}>
          <Textarea rows={2} {...register("notes")} />
        </Field>
        <Button type="submit" disabled={formState.isSubmitting || !services.length || !members.length}>
          {t("save")}
        </Button>
      </form>
    </Sheet>
  );
}
