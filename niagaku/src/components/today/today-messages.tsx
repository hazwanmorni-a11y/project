"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { MessageCircle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { markMessageSentAction, skipMessageAction } from "@/lib/actions/bookings";

export type DueMessage = {
  id: string;
  label: string;
  customer: string;
  time: string;
  text: string;
  waUrl: string;
};

export function TodayMessages({
  businessId,
  due,
  later,
}: {
  businessId: string;
  due: DueMessage[];
  later: DueMessage[];
}) {
  const t = useTranslations("today");
  const router = useRouter();
  const [done, setDone] = useState<Set<string>>(new Set());
  const [, startTransition] = useTransition();
  const remaining = due.filter((m) => !done.has(m.id));

  function finish(id: string, action: typeof markMessageSentAction) {
    setDone((s) => new Set(s).add(id));
    startTransition(async () => {
      await action(businessId, id);
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("due", { count: remaining.length })}</CardTitle>
        <CardDescription>{t("dueHint")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {remaining.length === 0 ? <p className="text-sm text-muted-foreground">{t("allDone")}</p> : null}
        <ul className="grid gap-3">
          {remaining.map((m) => (
            <li key={m.id} className="grid gap-2 rounded-lg border p-3" data-testid="due-message">
              <p className="text-sm">
                <span className="font-semibold">{m.label}</span> · {m.customer} · {m.time}
              </p>
              <p className="rounded-md bg-muted p-2 text-sm whitespace-pre-wrap">{m.text}</p>
              <div className="flex gap-2">
                <a
                  href={m.waUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonVariants({ variant: "whatsapp", className: "flex-1" })}
                  onClick={() => finish(m.id, markMessageSentAction)}
                >
                  <MessageCircle /> {t("send")}
                </a>
                <Button variant="ghost" onClick={() => finish(m.id, skipMessageAction)}>
                  {t("skip")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
        {later.length ? (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">
              {t("later", { count: later.length })}
            </summary>
            <ul className="mt-2 grid gap-1 text-muted-foreground">
              {later.map((m) => (
                <li key={m.id}>
                  {m.time} · {m.label} · {m.customer}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </CardContent>
    </Card>
  );
}
