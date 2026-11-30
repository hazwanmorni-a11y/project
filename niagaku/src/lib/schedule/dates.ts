import { WEEKDAYS, type Weekday, zonedParts } from "../time";

/** ISO weekday (1 = Monday ... 7 = Sunday) <-> our weekday keys. */
export function isoToWeekday(iso: number): Weekday {
  return WEEKDAYS[(iso - 1 + 7) % 7];
}
export function weekdayToIso(day: Weekday): number {
  return WEEKDAYS.indexOf(day) + 1;
}

/** Today's date (YYYY-MM-DD) in a time zone. */
export function localDateString(at: Date, tz: string): string {
  const p = zonedParts(at, tz);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** Add days to a YYYY-MM-DD date (calendar maths, no time zone involved). */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** ISO weekday of a YYYY-MM-DD date. */
export function isoWeekdayOf(date: string): number {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return dow === 0 ? 7 : dow;
}

/** Monday of the week containing `date`. */
export function startOfWeek(date: string): string {
  return addDays(date, 1 - isoWeekdayOf(date));
}

export function dateRange(from: string, days: number): string[] {
  return Array.from({ length: days }, (_, i) => addDays(from, i));
}

/** "Today", "Tomorrow" or "Wed 2 Dec". */
export function dayLabel(
  date: string,
  today: string,
  labels = { today: "Today", tomorrow: "Tomorrow" },
  locale = "en-GB",
) {
  // An empty `today` means "always show the date" (and must not crash).
  if (today && date === today) return labels.today;
  if (today && date === addDays(today, 1)) return labels.tomorrow;
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

/** "2:30pm" for an instant in the business time zone. */
export function formatTimeOfDay(at: Date | string, tz: string): string {
  const p = zonedParts(typeof at === "string" ? new Date(at) : at, tz);
  const suffix = p.hour < 12 ? "am" : "pm";
  const h12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
  return `${h12}:${String(p.minute).padStart(2, "0")}${suffix}`;
}

/** "Tue 1 Dec, 2:30pm" for an instant in the business time zone. */
export function formatSlot(at: Date | string, tz: string, locale = "en-GB"): string {
  const date = typeof at === "string" ? new Date(at) : at;
  const day = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: tz,
  }).format(date);
  return `${day}, ${formatTimeOfDay(date, tz)}`;
}

/** Minutes since local midnight of an instant in a time zone. */
export function minutesOfDay(at: Date | string, tz: string): number {
  return zonedParts(typeof at === "string" ? new Date(at) : at, tz).minutesOfDay;
}

/**
 * The instant for a local date + "HH:MM" in a time zone (no DST assumptions:
 * finds the offset at that moment). Used when staff pick a date and time.
 */
export function localToInstant(date: string, time: string, tz: string): Date {
  const [h, m] = time.split(":").map(Number);
  const guess = new Date(`${date}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00Z`);
  const p = zonedParts(guess, tz);
  const shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  const offset = shown - guess.getTime();
  return new Date(guess.getTime() - offset);
}
