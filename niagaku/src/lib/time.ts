/**
 * Time helpers. All business logic uses the business's IANA time zone
 * (default Asia/Brunei, UTC+8), never the device's zone.
 */
export const DEFAULT_TIMEZONE = "Asia/Brunei";

export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export type ZonedParts = {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  weekday: Weekday;
  /** minutes since local midnight */
  minutesOfDay: number;
};

const WEEKDAY_FROM_SHORT: Record<string, Weekday> = {
  Mon: "mon",
  Tue: "tue",
  Wed: "wed",
  Thu: "thu",
  Fri: "fri",
  Sat: "sat",
  Sun: "sun",
};

/** Wall-clock parts of `date` in time zone `tz`. */
export function zonedParts(date: Date, tz: string = DEFAULT_TIMEZONE): ZonedParts {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    weekday: "short",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour,
    minute,
    weekday: WEEKDAY_FROM_SHORT[parts.weekday as string],
    minutesOfDay: hour * 60 + minute,
  };
}

export function previousWeekday(day: Weekday): Weekday {
  const i = WEEKDAYS.indexOf(day);
  return WEEKDAYS[(i + 6) % 7];
}

/** "07:30" -> 450. Throws on malformed input. */
export function hhmmToMinutes(value: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) throw new RangeError(`Invalid time "${value}"`);
  return Number(match[1]) * 60 + Number(match[2]);
}

/** "07:30" -> "7:30am", "13:00" -> "1:00pm", "00:00" -> "12:00am" */
export function formatHhmm(value: string): string {
  const minutes = hhmmToMinutes(value);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const suffix = h < 12 ? "am" : "pm";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m.toString().padStart(2, "0")}${suffix}`;
}

/** Format an instant for display in the business time zone, e.g. "29 Nov 2026, 2:05 pm". */
export function formatDateTime(date: Date, tz: string = DEFAULT_TIMEZONE, locale = "en-GB"): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: tz,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}
