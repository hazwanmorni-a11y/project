import { describe, expect, it } from "vitest";
import { formatMoney, parseMoneyToCents, sumCents } from "@/lib/money";

describe("formatMoney", () => {
  it("formats BND as B$ with 2 decimals", () => {
    expect(formatMoney(150)).toBe("B$1.50");
    expect(formatMoney(0)).toBe("B$0.00");
    expect(formatMoney(5)).toBe("B$0.05");
  });
  it("adds thousands separators", () => {
    expect(formatMoney(123456789)).toBe("B$1,234,567.89");
  });
  it("supports SGD and MYR", () => {
    expect(formatMoney(250, "SGD")).toBe("S$2.50");
    expect(formatMoney(250, "MYR")).toBe("RM2.50");
  });
  it("formats negatives", () => {
    expect(formatMoney(-2500)).toBe("-B$25.00");
  });
  it("rejects non-integer cents", () => {
    expect(() => formatMoney(1.5)).toThrow(RangeError);
  });
});

describe("parseMoneyToCents", () => {
  it.each([
    ["1.5", 150],
    ["1.50", 150],
    ["B$1.50", 150],
    ["rm 3", 300],
    ["1,234.56", 123456],
    ["0.1", 10],
    ["-2", -200],
  ])("parses %s", (input, cents) => {
    expect(parseMoneyToCents(input)).toBe(cents);
  });
  it.each(["", "abc", "1.234", "1..2", "1.2.3"])("rejects %s", (input) => {
    expect(parseMoneyToCents(input)).toBeNull();
  });
  it("avoids float rounding (0.1 + 0.2)", () => {
    expect(sumCents([parseMoneyToCents("0.1")!, parseMoneyToCents("0.2")!])).toBe(30);
  });
});
