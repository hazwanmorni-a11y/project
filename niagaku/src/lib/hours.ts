import { z } from "zod";
import { WEEKDAYS, type Weekday, hhmmToMinutes, previousWeekday, zonedParts, DEFAULT_TIMEZONE } from "./time";

/**
 * Opening hours: per weekday, a list of ranges. A range whose close is <= open
 * runs past midnight (e.g. 18:00-02:00). An empty list means closed that day.
 */
const timeString = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Use HH:MM");

export const timeRangeSchema = z
  .object({ open: timeString, close: timeString })
  .refine((r) => r.open !== r.close, { message: "Open and close cannot be the same" });

export const openingHoursSchema = z.object(
  Object.fromEntries(WEEKDAYS.map((d) => [d, z.array(timeRangeSchema).max(3)])) as Record<
    Weekday,
    z.ZodArray<typeof timeRangeSchema>
  >,
);

export type TimeRange = z.infer<typeof timeRangeSchema>;
export type OpeningHours = z.infer<typeof openingHoursSchema>;

export function emptyHours(): OpeningHours {
  return Object.fromEntries(WEEKDAYS.map((d) => [d, []])) as unknown as OpeningHours;
}

export function defaultHours(): OpeningHours {
  const hours = emptyHours();
  for (const d of WEEKDAYS) hours[d] = d === "fri" ? [] : [{ open: "07:00", close: "14:00" }];
  return hours;
}

/** Lenient parser for jsonb from the database: unknown or bad data becomes closed. */
export function parseOpeningHours(value: unknown): OpeningHours {
  const result = openingHoursSchema.safeParse(value);
  if (result.success) return result.data;
  const hours = emptyHours();
  if (value && typeof value === "object") {
    for (const d of WEEKDAYS) {
      const day = z.array(timeRangeSchema).safeParse((value as Record<string, unknown>)[d]);
      if (day.success) hours[d] = day.data;
    }
  }
  return hours;
}

function overnight(range: TimeRange): boolean {
  return hhmmToMinutes(range.close) <= hhmmToMinutes(range.open);
}

/** Is the business open at instant `at`, evaluated in time zone `tz`? */
export function isOpenAt(hours: OpeningHours, at: Date, tz: string = DEFAULT_TIMEZONE): boolean {
  const { weekday, minutesOfDay } = zonedParts(at, tz);
  for (const range of hours[weekday]) {
    const open = hhmmToMinutes(range.open);
    const close = hhmmToMinutes(range.close);
    if (overnight(range) ? minutesOfDay >= open : minutesOfDay >= open && minutesOfDay < close) {
      return true;
    }
  }
  // Ranges from yesterday that spill past midnight.
  for (const range of hours[previousWeekday(weekday)]) {
    if (overnight(range) && minutesOfDay < hhmmToMinutes(range.close)) return true;
  }
  return false;
}

export function todayKey(at: Date, tz: string = DEFAULT_TIMEZONE): Weekday {
  return zonedParts(at, tz).weekday;
}

export type NextOpening = { day: import("./time").Weekday; time: string; inDays: number };

/** When the business next opens after `at` (within 7 days), or null if never. */
export function nextOpening(
  hours: OpeningHours,
  at: Date,
  tz: string = DEFAULT_TIMEZONE,
): NextOpening | null {
  const { weekday, minutesOfDay } = zonedParts(at, tz);
  const start = WEEKDAYS.indexOf(weekday);
  for (let inDays = 0; inDays <= 7; inDays++) {
    const day = WEEKDAYS[(start + inDays) % 7];
    const opens = hours[day]
      .map((r) => r.open)
      .filter((open) => inDays > 0 || hhmmToMinutes(open) > minutesOfDay)
      .sort();
    if (opens.length) return { day, time: opens[0], inDays };
  }
  return null;
}
