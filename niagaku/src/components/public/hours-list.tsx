import { getTranslations } from "next-intl/server";
import type { OpeningHours } from "@/lib/hours";
import { formatHhmm, WEEKDAYS, type Weekday } from "@/lib/time";
import { cn } from "@/lib/utils";

export async function HoursList({ hours, today, tz }: { hours: OpeningHours; today: Weekday; tz: string }) {
  const t = await getTranslations("publicPage");
  const th = await getTranslations("hours");
  return (
    <>
      <dl className="grid gap-1.5">
        {WEEKDAYS.map((day) => (
          <div
            key={day}
            className={cn("flex justify-between gap-4 text-sm", day === today && "font-semibold")}
          >
            <dt>
              {th(`days.${day}`)}
              {day === today ? <span className="sr-only"> ({t("today")})</span> : null}
            </dt>
            <dd className="text-right">
              {hours[day].length === 0
                ? th("closed")
                : hours[day].map((r) => `${formatHhmm(r.open)} – ${formatHhmm(r.close)}`).join(", ")}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-muted-foreground">{t("timezone", { tz })}</p>
    </>
  );
}
