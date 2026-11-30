"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { BookingSlot } from "@/lib/bookings/types";
import { addDays, dayLabel, formatTimeOfDay } from "@/lib/schedule/dates";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/** Date chips + free start times for a service (read from get_booking_slots). */
export function TimeSlots({
  slug,
  serviceId,
  memberId,
  timezone,
  today,
  horizonDays,
  value,
  onChange,
}: {
  slug: string;
  serviceId: string;
  memberId: string | null;
  timezone: string;
  today: string;
  horizonDays: number;
  value: string | null;
  onChange: (start: string | null) => void;
}) {
  const t = useTranslations("booking");
  const [date, setDate] = useState(today);
  const [result, setResult] = useState<{ key: string; slots: BookingSlot[] } | null>(null);
  const key = `${serviceId}|${memberId ?? ""}|${date}`;
  const slots = result?.key === key ? result.slots : null;
  const days = Array.from({ length: Math.min(horizonDays + 1, 21) }, (_, i) => addDays(today, i));

  useEffect(() => {
    let cancelled = false;
    createClient()
      .rpc("get_booking_slots", {
        p_slug: slug,
        p_service_id: serviceId,
        p_date: date,
        p_member_id: memberId ?? undefined,
      })
      .then(({ data }) => {
        if (!cancelled) setResult({ key, slots: (data as unknown as BookingSlot[]) ?? [] });
      });
    return () => {
      cancelled = true;
    };
  }, [slug, serviceId, memberId, date, key]);

  return (
    <div className="grid gap-3">
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label={t("date")}>
        {days.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={d === date}
            onClick={() => {
              setDate(d);
              onChange(null);
            }}
            className={cn(
              "h-10 shrink-0 rounded-full border px-4 text-sm font-medium",
              d === date ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent",
            )}
          >
            {dayLabel(d, today, { today: t("today"), tomorrow: t("tomorrow") })}
          </button>
        ))}
      </div>
      {slots === null ? (
        <p className="text-sm text-muted-foreground">{t("loading")}</p>
      ) : slots.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("noTimes")}</p>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="radiogroup" aria-label={t("time")}>
          {slots.map((s) => (
            <button
              key={s.start}
              type="button"
              role="radio"
              aria-checked={value === s.start}
              onClick={() => onChange(s.start)}
              className={cn(
                "h-11 rounded-lg border text-sm",
                value === s.start ? "border-primary bg-secondary font-semibold" : "hover:bg-accent",
              )}
            >
              {formatTimeOfDay(s.start, timezone)}
            </button>
          ))}
        </div>
      )}
      <p className="text-xs text-muted-foreground">{t("timezone", { tz: timezone })}</p>
    </div>
  );
}
