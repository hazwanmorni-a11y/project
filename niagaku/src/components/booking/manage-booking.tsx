"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { MessageCircle } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cancelByTokenAction, rescheduleByTokenAction } from "@/lib/actions/bookings";
import { TimeSlots } from "./time-slots";

export function ManageBooking({
  token,
  slug,
  serviceId,
  timezone,
  today,
  canChange,
  canCancel,
  cutoffMinutes,
}: {
  token: string;
  slug: string;
  serviceId: string | null;
  timezone: string;
  today: string;
  canChange: boolean;
  canCancel: boolean;
  cutoffMinutes: number;
}) {
  const t = useTranslations("manageBooking");
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "reschedule">("idle");
  const [start, setStart] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notify, setNotify] = useState<{ text: string; url: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const hours = Math.round(cutoffMinutes / 60);

  if (notify) {
    return (
      <div className="grid gap-3">
        <Alert variant="success">{notify.text}</Alert>
        <a
          href={notify.url}
          className={buttonVariants({ variant: "whatsapp", size: "lg" })}
          data-testid="notify-business"
        >
          <MessageCircle /> {t("tellShop")}
        </a>
      </div>
    );
  }

  if (!canChange && !canCancel) {
    return <p className="text-sm text-muted-foreground">{t("cannotChange", { hours })}</p>;
  }

  return (
    <div className="grid gap-3">
      {error ? <Alert variant="destructive">{error}</Alert> : null}
      {mode === "reschedule" && serviceId ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("pickNew")}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <TimeSlots
              slug={slug}
              serviceId={serviceId}
              memberId={null}
              timezone={timezone}
              today={today}
              horizonDays={30}
              value={start}
              onChange={setStart}
            />
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setMode("idle")}>
                {t("back")}
              </Button>
              <Button
                className="flex-1"
                disabled={!start || pending}
                onClick={() =>
                  startTransition(async () => {
                    setError(null);
                    const r = await rescheduleByTokenAction(token, start!);
                    if (!r.ok) return setError(r.error);
                    setNotify({ text: t("rescheduled"), url: r.waUrl });
                    router.refresh();
                  })
                }
              >
                {t("confirmNew")}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {canChange && serviceId ? (
            <Button variant="outline" size="lg" onClick={() => setMode("reschedule")}>
              {t("reschedule")}
            </Button>
          ) : null}
          {canCancel ? (
            <Button
              variant="outline"
              size="lg"
              className="text-destructive"
              disabled={pending}
              onClick={() => {
                if (!window.confirm(t("cancelConfirm"))) return;
                startTransition(async () => {
                  setError(null);
                  const r = await cancelByTokenAction(token);
                  if (!r.ok) return setError(r.error);
                  setNotify({ text: t("cancelled"), url: r.waUrl });
                  router.refresh();
                });
              }}
            >
              {t("cancel")}
            </Button>
          ) : null}
        </div>
      )}
      <p className="text-xs text-muted-foreground">{t("changeRule", { hours })}</p>
    </div>
  );
}
