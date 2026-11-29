"use client";

import { useTranslations } from "next-intl";
import { Copy, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { OpeningHours } from "@/lib/hours";
import { WEEKDAYS, type Weekday } from "@/lib/time";

/** Weekly opening hours editor: per day, closed toggle and up to 3 ranges. */
export function HoursEditor({
  value,
  onChange,
  error,
}: {
  value: OpeningHours;
  onChange: (next: OpeningHours) => void;
  error?: string;
}) {
  const t = useTranslations("hours");

  const setDay = (day: Weekday, ranges: OpeningHours[Weekday]) => onChange({ ...value, [day]: ranges });

  return (
    <fieldset className="grid gap-3" aria-describedby={error ? "hours-error" : undefined}>
      <legend className="mb-1 text-sm font-medium">{t("legend")}</legend>
      {WEEKDAYS.map((day) => {
        const ranges = value[day];
        const open = ranges.length > 0;
        return (
          <div key={day} className="rounded-lg border p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">{t(`days.${day}`)}</span>
              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-[var(--primary)]"
                  checked={open}
                  onChange={(e) => setDay(day, e.target.checked ? [{ open: "08:00", close: "17:00" }] : [])}
                />
                {open ? t("open") : t("closed")}
              </label>
            </div>
            {open ? (
              <div className="mt-3 grid gap-2">
                {ranges.map((range, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <label className="sr-only" htmlFor={`${day}-${i}-open`}>
                      {t("opensAt", { day: t(`days.${day}`) })}
                    </label>
                    <input
                      id={`${day}-${i}-open`}
                      type="time"
                      className="h-10 flex-1 rounded-md border border-input bg-background px-2"
                      value={range.open}
                      onChange={(e) =>
                        setDay(
                          day,
                          ranges.map((r, j) => (j === i ? { ...r, open: e.target.value } : r)),
                        )
                      }
                    />
                    <span aria-hidden>–</span>
                    <label className="sr-only" htmlFor={`${day}-${i}-close`}>
                      {t("closesAt", { day: t(`days.${day}`) })}
                    </label>
                    <input
                      id={`${day}-${i}-close`}
                      type="time"
                      className="h-10 flex-1 rounded-md border border-input bg-background px-2"
                      value={range.close}
                      onChange={(e) =>
                        setDay(
                          day,
                          ranges.map((r, j) => (j === i ? { ...r, close: e.target.value } : r)),
                        )
                      }
                    />
                    {ranges.length > 1 ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t("removeRange")}
                        onClick={() =>
                          setDay(
                            day,
                            ranges.filter((_, j) => j !== i),
                          )
                        }
                      >
                        <X />
                      </Button>
                    ) : null}
                  </div>
                ))}
                <div className="flex flex-wrap gap-2">
                  {ranges.length < 3 ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDay(day, [...ranges, { open: "17:00", close: "21:00" }])}
                    >
                      <Plus /> {t("addRange")}
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      onChange(
                        Object.fromEntries(
                          WEEKDAYS.map((d) => [d, ranges.map((r) => ({ ...r }))]),
                        ) as OpeningHours,
                      )
                    }
                  >
                    <Copy /> {t("copyToAll")}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        );
      })}
      <p className="text-xs text-muted-foreground">{t("overnightHint")}</p>
      {error ? (
        <p id="hours-error" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
