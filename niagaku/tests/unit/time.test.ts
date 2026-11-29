import { describe, expect, it } from "vitest";
import { formatDateTime, formatHhmm, hhmmToMinutes, isValidTimeZone, zonedParts } from "@/lib/time";
import { defaultHours, emptyHours, isOpenAt, parseOpeningHours } from "@/lib/hours";

// 2026-11-30 is a Monday. 02:00Z = 10:00 in Brunei (UTC+8).
const MON_10AM_BN = new Date("2026-11-30T02:00:00Z");

describe("zonedParts", () => {
  it("reads wall clock in Asia/Brunei regardless of device TZ", () => {
    const p = zonedParts(MON_10AM_BN, "Asia/Brunei");
    expect(p).toMatchObject({ year: 2026, month: 11, day: 30, hour: 10, minute: 0, weekday: "mon" });
  });
  it("crosses the date line correctly", () => {
    // 2026-11-29T20:00Z is Monday 04:00 in Brunei but Sunday in UTC.
    expect(zonedParts(new Date("2026-11-29T20:00:00Z"), "Asia/Brunei").weekday).toBe("mon");
  });
  it("reports midnight as hour 0", () => {
    expect(zonedParts(new Date("2026-11-29T16:00:00Z"), "Asia/Brunei").hour).toBe(0);
  });
});

describe("time strings", () => {
  it("converts HH:MM", () => {
    expect(hhmmToMinutes("07:30")).toBe(450);
    expect(() => hhmmToMinutes("24:00")).toThrow();
  });
  it("formats 12-hour", () => {
    expect(formatHhmm("00:00")).toBe("12:00am");
    expect(formatHhmm("13:05")).toBe("1:05pm");
  });
  it("validates time zones", () => {
    expect(isValidTimeZone("Asia/Brunei")).toBe(true);
    expect(isValidTimeZone("Mars/Base")).toBe(false);
  });
  it("formats a date in the business zone", () => {
    expect(formatDateTime(MON_10AM_BN, "Asia/Brunei")).toMatch(/30 Nov 2026, 10:00\sam/i);
  });
});

describe("isOpenAt", () => {
  it("open inside a range, closed outside", () => {
    const h = defaultHours(); // 07:00-14:00 except Friday
    expect(isOpenAt(h, MON_10AM_BN, "Asia/Brunei")).toBe(true);
    expect(isOpenAt(h, new Date("2026-11-30T07:00:00Z"), "Asia/Brunei")).toBe(false); // 15:00
  });
  it("close time is exclusive", () => {
    const h = defaultHours();
    expect(isOpenAt(h, new Date("2026-11-30T06:00:00Z"), "Asia/Brunei")).toBe(false); // 14:00
  });
  it("closed on Friday in default hours", () => {
    expect(isOpenAt(defaultHours(), new Date("2026-12-04T02:00:00Z"), "Asia/Brunei")).toBe(false);
  });
  it("supports past-midnight hours", () => {
    const h = emptyHours();
    h.sat = [{ open: "18:00", close: "02:00" }];
    expect(isOpenAt(h, new Date("2026-12-05T15:00:00Z"), "Asia/Brunei")).toBe(true); // Sat 23:00
    expect(isOpenAt(h, new Date("2026-12-05T17:30:00Z"), "Asia/Brunei")).toBe(true); // Sun 01:30
    expect(isOpenAt(h, new Date("2026-12-05T18:30:00Z"), "Asia/Brunei")).toBe(false); // Sun 02:30
  });
  it("supports split shifts", () => {
    const h = emptyHours();
    h.mon = [
      { open: "07:00", close: "09:00" },
      { open: "17:00", close: "21:00" },
    ];
    expect(isOpenAt(h, MON_10AM_BN, "Asia/Brunei")).toBe(false);
    expect(isOpenAt(h, new Date("2026-11-30T10:00:00Z"), "Asia/Brunei")).toBe(true); // 18:00
  });
});

describe("parseOpeningHours", () => {
  it("treats garbage as closed", () => {
    expect(parseOpeningHours(null)).toEqual(emptyHours());
    const parsed = parseOpeningHours({ mon: [{ open: "07:00", close: "10:00" }], tue: "bad" });
    expect(parsed.mon).toHaveLength(1);
    expect(parsed.tue).toEqual([]);
  });
});

describe("nextOpening", () => {
  it("finds a later opening today", async () => {
    const { nextOpening } = await import("@/lib/hours");
    const h = emptyHours();
    h.mon = [{ open: "17:00", close: "21:00" }];
    expect(nextOpening(h, MON_10AM_BN, "Asia/Brunei")).toEqual({ day: "mon", time: "17:00", inDays: 0 });
  });
  it("finds the next open day", async () => {
    const { nextOpening } = await import("@/lib/hours");
    expect(nextOpening(defaultHours(), new Date("2026-12-03T08:00:00Z"), "Asia/Brunei")).toEqual({
      day: "sat",
      time: "07:00",
      inDays: 2,
    }); // Thursday 16:00, Friday closed
  });
  it("returns null when never open", async () => {
    const { nextOpening } = await import("@/lib/hours");
    expect(nextOpening(emptyHours(), MON_10AM_BN, "Asia/Brunei")).toBeNull();
  });
});
