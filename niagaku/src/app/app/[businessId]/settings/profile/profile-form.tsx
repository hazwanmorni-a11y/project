"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import type { z } from "zod";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { updateProfileAction } from "@/lib/actions/profile";
import { profileSchema } from "@/lib/validation/business";

export function ProfileForm({ email, fullName }: { email: string; fullName: string }) {
  const t = useTranslations("settings.profile");
  const router = useRouter();
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const { register, handleSubmit, formState } = useForm<z.input<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: { full_name: fullName },
  });

  return (
    <Card>
      <CardContent className="pt-5">
        <form
          noValidate
          className="grid gap-5"
          onSubmit={handleSubmit(async (values) => {
            const result = await updateProfileAction(values);
            setStatus(result.ok ? { ok: true, message: t("saved") } : { ok: false, message: result.error });
            if (result.ok) router.refresh();
          })}
        >
          <Field id="account" label={t("account")}>
            <Input value={email} readOnly disabled />
          </Field>
          <Field id="full_name" label={t("nameLabel")} error={formState.errors.full_name?.message}>
            <Input autoComplete="name" {...register("full_name")} />
          </Field>
          {status ? <Alert variant={status.ok ? "success" : "destructive"}>{status.message}</Alert> : null}
          <Button type="submit" className="sm:w-fit" disabled={formState.isSubmitting}>
            {t("save")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
