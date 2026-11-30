"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { dayLabel, formatTimeOfDay, localDateString } from "@/lib/schedule/dates";
import { cn } from "@/lib/utils";

type Slot = { start: string; end: string; remaining: number };

/**
 * "When?" step: order now (if allowed and open) or choose an available pickup slot.
 * Slots come straight from get_pickup_slots (full, past and cut-off slots are never listed).
 */
export function WhenPicker({
  slug,
  timezone,
  today,
  canAsap,
  canPreorder,
  value,
  onChange,
  error,
}: {
  slug: string;
  timezone: string;
  today: string;
  canAsap: boolean;
  canPreorder: boolean;
  value: string | null;
  onChange: (value: string | null) => void;
  error?: string;
}) {
  const t = useTranslations("store.when");
  const [mode, setMode] = useState<"now" | "later">(canAsap ? "now" : "later");
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [day, setDay] = useState<string | null>(null);

  useEffect(() => {
    if (!canPreorder || mode !== "later" || slots) return;
    let cancelled = false;
    createClient()
      .rpc("get_pickup_slots", { p_slug: slug, p_from: today, p_days: 7 })
      .then(({ data }) => {
        if (!cancelled) setSlots(((data as unknown as Slot[]) ?? []).slice(0, 200));
      });
    return () => {
      cancelled = true;
    };
  }, [canPreorder, mode, slots, slug, today]);

  const byDay = useMemo(() => {
    const map = new Map<string, Slot[]>();
    for (const s of slots ?? []) {
      const d = localDateString(new Date(s.start), timezone);
      map.set(d, [...(map.get(d) ?? []), s]);
    }
    return map;
  }, [slots, timezone]);
  const days = [...byDay.keys()];
  const activeDay = day && byDay.has(day) ? day : (days[0] ?? null);

  return (
    <fieldset className="grid gap-3" aria-describedby={error ? "when-error" : undefined}>
      <legend className="mb-1 text-sm font-medium">{t("label")}</legend>
      {canAsap && canPreorder ? (
        <div className="grid grid-cols-2 gap-2">
          {(["now", "later"] as const).map((m) => (
            <label
              key={m}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 has-[:checked]:border-primary has-[:checked]:bg-secondary"
            >
              <input
                type="radio"
                name="when-mode"
                className="size-4 accent-[var(--primary)]"
                checked={mode === m}
                onChange={() => {
                  setMode(m);
                  if (m === "now") onChange(null);
                }}
              />
              {t(m)}
            </label>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{canAsap ? t("nowOnly") : t("laterOnly")}</p>
      )}

      {mode === "later" && canPreorder ? (
        slots === null ? (
          <p className="text-sm text-muted-foreground">{t("loading")}</p>
        ) : days.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("none")}</p>
        ) : (
          <div className="grid gap-3">
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label={t("day")}>
              {days.map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={d === activeDay}
                  onClick={() => setDay(d)}
                  className={cn(
                    "h-10 shrink-0 rounded-full border px-4 text-sm font-medium",
                    d === activeDay ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent",
                  )}
                >
                  {dayLabel(d, today, { today: t("today"), tomorrow: t("tomorrow") })}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t("time")}>
              {(activeDay ? byDay.get(activeDay)! : []).map((s) => {
                const selected = value === s.start;
                return (
                  <button
                    key={s.start}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => onChange(s.start)}
                    className={cn(
                      "grid min-h-12 place-items-center rounded-lg border px-2 py-1 text-sm",
                      selected ? "border-primary bg-secondary font-semibold" : "hover:bg-accent",
                    )}
                  >
                    <span>{formatTimeOfDay(s.start, timezone)}</span>
                    {s.remaining <= 3 ? (
                      <span className="text-xs text-muted-foreground">{t("left", { n: s.remaining })}</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        )
      ) : null}
      {error ? (
        <p id="when-error" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
