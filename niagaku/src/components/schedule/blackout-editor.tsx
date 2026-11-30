"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { addBlackoutAction, removeBlackoutAction } from "@/lib/actions/schedule";
import { dayLabel } from "@/lib/schedule/dates";

export function BlackoutEditor({
  businessId,
  dates,
}: {
  businessId: string;
  dates: { id: string; date: string; reason: string | null }[];
}) {
  const t = useTranslations("schedule.blackout");
  const router = useRouter();
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <form
          className="grid gap-2 sm:grid-cols-[auto_1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            startTransition(async () => {
              const r = await addBlackoutAction(businessId, { date, reason });
              if (!r.ok) return setError(r.error);
              setDate("");
              setReason("");
              router.refresh();
            });
          }}
        >
          <label className="sr-only" htmlFor="blackout-date">
            {t("date")}
          </label>
          <Input
            id="blackout-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
          <label className="sr-only" htmlFor="blackout-reason">
            {t("reason")}
          </label>
          <Input
            id="blackout-reason"
            placeholder={t("reasonPlaceholder")}
            value={reason}
            maxLength={80}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button type="submit" variant="outline" disabled={!date || pending}>
            {t("add")}
          </Button>
        </form>
        {error ? <Alert variant="destructive">{error}</Alert> : null}
        {dates.length ? (
          <ul className="divide-y">
            {dates.map((d) => (
              <li key={d.id} className="flex items-center gap-3 py-2">
                <span className="font-medium">{dayLabel(d.date, "")}</span>
                <span className="flex-1 text-sm text-muted-foreground">{d.reason}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("removeLabel", { date: d.date })}
                  onClick={() =>
                    startTransition(async () => {
                      await removeBlackoutAction(businessId, d.id);
                      router.refresh();
                    })
                  }
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{t("none")}</p>
        )}
      </CardContent>
    </Card>
  );
}
