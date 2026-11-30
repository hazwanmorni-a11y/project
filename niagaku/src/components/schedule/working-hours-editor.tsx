"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { HoursEditor } from "@/components/business/hours-editor";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { saveWorkingHoursAction } from "@/lib/actions/schedule";
import type { OpeningHours } from "@/lib/hours";

export function WorkingHoursEditor({
  businessId,
  members,
  hoursByMember,
}: {
  businessId: string;
  members: { id: string; name: string }[];
  hoursByMember: Record<string, OpeningHours>;
}) {
  const t = useTranslations("schedule.hours");
  const router = useRouter();
  const [memberId, setMemberId] = useState(members[0]?.id ?? "");
  const [drafts, setDrafts] = useState<Record<string, OpeningHours>>({});
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const value = drafts[memberId] ?? hoursByMember[memberId];

  if (!members.length || !value) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {members.length > 1 ? (
          <div className="grid gap-2">
            <label htmlFor="hours-member" className="text-sm font-medium">
              {t("member")}
            </label>
            <Select id="hours-member" value={memberId} onChange={(e) => setMemberId(e.target.value)}>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </div>
        ) : null}
        <HoursEditor value={value} onChange={(next) => setDrafts((d) => ({ ...d, [memberId]: next }))} />
        {status ? <Alert variant={status.ok ? "success" : "destructive"}>{status.text}</Alert> : null}
        <Button
          className="sm:w-fit"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const r = await saveWorkingHoursAction(businessId, memberId, value);
              setStatus(r.ok ? { ok: true, text: t("saved") } : { ok: false, text: r.error });
              if (r.ok) router.refresh();
            })
          }
        >
          {t("save")}
        </Button>
      </CardContent>
    </Card>
  );
}
