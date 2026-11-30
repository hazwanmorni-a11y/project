import { describe, expect, it } from "vitest";
import {
  addDays,
  dateRange,
  dayLabel,
  formatSlot,
  formatTimeOfDay,
  isoToWeekday,
  isoWeekdayOf,
  localDateString,
  localToInstant,
  minutesOfDay,
  startOfWeek,
  weekdayToIso,
} from "@/lib/schedule/dates";
import {
  buildBookingChangeMessage,
  buildBookingMessage,
  buildBookingStatusMessage,
} from "@/lib/bookings/messages";
import { buildScheduledMessage } from "@/lib/schedule/scheduled-messages";
import { buildOrderMessage } from "@/lib/orders/messages";

// 2026-12-01 is a Tuesday. 06:30Z = 14:30 in Brunei.
const TUE_230PM = "2026-12-01T06:30:00Z";

describe("dates", () => {
  it("maps ISO weekdays", () => {
    expect(isoToWeekday(1)).toBe("mon");
    expect(isoToWeekday(7)).toBe("sun");
    expect(weekdayToIso("sun")).toBe(7);
    expect(isoWeekdayOf("2026-12-01")).toBe(2);
    expect(isoWeekdayOf("2026-12-06")).toBe(7);
  });
  it("does calendar maths without time zone drift", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(startOfWeek("2026-12-03")).toBe("2026-11-30");
    expect(startOfWeek("2026-12-06")).toBe("2026-11-30");
    expect(dateRange("2026-12-30", 3)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
  });
  it("gets the local date in Brunei (device is in Los Angeles in tests)", () => {
    expect(localDateString(new Date("2026-11-30T17:00:00Z"), "Asia/Brunei")).toBe("2026-12-01");
  });
  it("formats slots in the business time zone", () => {
    expect(formatTimeOfDay(TUE_230PM, "Asia/Brunei")).toBe("2:30pm");
    expect(formatSlot(TUE_230PM, "Asia/Brunei")).toBe("Tue 1 Dec, 2:30pm");
    expect(formatTimeOfDay("2026-12-01T16:00:00Z", "Asia/Brunei")).toBe("12:00am");
    expect(minutesOfDay(TUE_230PM, "Asia/Brunei")).toBe(14 * 60 + 30);
  });
  it("labels days", () => {
    expect(dayLabel("2026-12-01", "2026-12-01")).toBe("Today");
    expect(dayLabel("2026-12-02", "2026-12-01")).toBe("Tomorrow");
    expect(dayLabel("2026-12-03", "2026-12-01")).toBe("Thu 3 Dec");
    expect(dayLabel("2027-03-10", "")).toBe("Wed 10 Mar"); // no "today": plain date, no crash
  });
  it("converts a local date and time to an instant", () => {
    expect(localToInstant("2026-12-01", "14:30", "Asia/Brunei").toISOString()).toBe(
      "2026-12-01T06:30:00.000Z",
    );
    expect(localToInstant("2026-12-01", "00:15", "Asia/Brunei").toISOString()).toBe(
      "2026-11-30T16:15:00.000Z",
    );
  });
});

const booking = {
  booking_no: "GD-B0001",
  business_name: "Gunting Demo",
  service_name: "Haircut",
  duration_minutes: 30,
  price_cents: 800,
  currency: "BND" as const,
  member_name: "Rizal",
  start_at: TUE_230PM,
  timezone: "Asia/Brunei",
  customer_name: "Siti",
  notes: "Short on the sides",
  manage_url: "https://niagaku.app/a/0123456789abcdef0123456789abcdef",
};

describe("booking messages", () => {
  it("new booking message is exact", () => {
    expect(buildBookingMessage(booking)).toBe(
      [
        "📅 *New booking GD-B0001*",
        "Gunting Demo",
        "",
        "Haircut (30 min) — B$8.00",
        "🕒 Tue 1 Dec, 2:30pm",
        "💈 With: Rizal",
        "👤 Siti",
        "📝 Short on the sides",
        "",
        "Manage booking: https://niagaku.app/a/0123456789abcdef0123456789abcdef",
      ].join("\n"),
    );
  });
  it("status messages", () => {
    expect(buildBookingStatusMessage({ ...booking, status: "confirmed" })).toBe(
      "Hi Siti, your booking GD-B0001 for Haircut with Rizal on Tue 1 Dec, 2:30pm is confirmed ✅\n\nView or change: " +
        booking.manage_url,
    );
    expect(buildBookingStatusMessage({ ...booking, status: "completed" })).not.toContain("View or change");
  });
  it("change messages", () => {
    expect(buildBookingChangeMessage("rescheduled", booking)).toContain(
      "moved my booking GD-B0001 (Haircut) to Tue 1 Dec, 2:30pm",
    );
    expect(buildBookingChangeMessage("cancelled", booking)).toContain("cancelled my booking GD-B0001");
  });
});

describe("scheduled messages", () => {
  const payload = { ...booking, token: "0123456789abcdef0123456789abcdef" };
  it("reminders", () => {
    expect(buildScheduledMessage("booking_reminder_24h", payload, "https://niagaku.app")).toBe(
      "Hi Siti, a reminder of your Haircut at Gunting Demo tomorrow, Tue 1 Dec, 2:30pm. See you then! 💈\n\nNeed to change it? https://niagaku.app/a/0123456789abcdef0123456789abcdef",
    );
    expect(buildScheduledMessage("booking_reminder_2h", payload, "https://x")).toBe(
      "Hi Siti, see you at 2:30pm today for your Haircut at Gunting Demo. 🙂",
    );
  });
  it("pre-order reminder", () => {
    const msg = buildScheduledMessage(
      "preorder_reminder",
      {
        order_no: "WD-0009",
        customer_name: "Ali",
        business_name: "Warung Demo",
        scheduled_for: "2026-12-01T04:30:00Z",
        fulfilment: "pickup",
        token: "abc",
        timezone: "Asia/Brunei",
      },
      "https://niagaku.app",
    );
    expect(msg).toBe(
      "Hi Ali, your pre-order WD-0009 from Warung Demo is scheduled for pickup at 12:30pm today.\n\nOrder status: https://niagaku.app/o/abc",
    );
  });
});

describe("pre-order message", () => {
  it("adds the pickup time", () => {
    const msg = buildOrderMessage({
      order_no: "WD-0009",
      business_name: "Warung Demo",
      items: [],
      subtotal_cents: 0,
      currency: "BND",
      fulfilment: "pickup",
      address: null,
      customer_name: "Ali",
      notes: null,
      status_url: "https://x/o/1",
      scheduled_for: "2026-12-01T04:30:00Z",
      timezone: "Asia/Brunei",
    });
    expect(msg).toContain("🛍️ Pickup\n🕒 Tue 1 Dec, 12:30pm\n👤 Ali");
  });
});
