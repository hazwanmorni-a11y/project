import { describe, expect, it } from "vitest";
import { formatPhoneForDisplay, normalizePhone, toWaDigits } from "@/lib/phone";

describe("normalizePhone", () => {
  it.each([
    ["7123456", "+6737123456"],
    ["712 3456", "+6737123456"],
    ["+673 712-3456", "+6737123456"],
    ["(673) 7123456", "+6737123456"],
    ["6737123456", "+6737123456"],
    ["00 65 9123 4567", "+6591234567"],
    ["+60 12-345 6789", "+60123456789"],
  ])("%s -> %s", (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });
  it("uses the given default country", () => {
    expect(normalizePhone("012-345 6789", "60")).toBe("+60123456789");
    expect(normalizePhone("9123 4567", "65")).toBe("+6591234567");
  });
  it.each(["", "abc", "12", "+673 12345", "+673 71234567", "71+23456", "+0123456789"])(
    "rejects %s",
    (input) => {
      expect(normalizePhone(input)).toBeNull();
    },
  );
});

describe("display helpers", () => {
  it("strips to digits for wa.me", () => {
    expect(toWaDigits("+6737123456")).toBe("6737123456");
  });
  it("groups Brunei numbers", () => {
    expect(formatPhoneForDisplay("+6737123456")).toBe("+673 712 3456");
  });
});
