import { describe, expect, it } from "vitest";
import { checkSlug, slugify } from "@/lib/slug";
import { businessInputSchema, inviteSchema } from "@/lib/validation/business";
import { defaultHours } from "@/lib/hours";
import { safeNextPath } from "@/lib/site";

describe("slug", () => {
  it("slugifies names", () => {
    expect(slugify("Warung Demo")).toBe("warung-demo");
    expect(slugify("  Kopi & Roti — KB!! ")).toBe("kopi-and-roti-kb");
    expect(slugify("Café Délice")).toBe("cafe-delice");
  });
  it("caps length without trailing hyphen", () => {
    const s = slugify("a".repeat(39) + " b");
    expect(s.length).toBeLessThanOrEqual(40);
    expect(s.endsWith("-")).toBe(false);
  });
  it("checks rules", () => {
    expect(checkSlug("ab")).toBe("too_short");
    expect(checkSlug("app")).toBe("reserved");
    expect(checkSlug("bad--slug")).toBe("invalid");
    expect(checkSlug("-bad")).toBe("invalid");
    expect(checkSlug("Warung")).toBe("invalid");
    expect(checkSlug("warung-demo")).toBeNull();
  });
});

const valid = {
  name: "Warung Demo",
  slug: "warung-demo",
  category: "food",
  whatsapp_number: "712 3456",
  address: "",
  currency: "BND",
  timezone: "Asia/Brunei",
  opening_hours: defaultHours(),
  is_public: true,
};

describe("businessInputSchema", () => {
  it("accepts and normalises a valid business", () => {
    const parsed = businessInputSchema.parse(valid);
    expect(parsed.whatsapp_number).toBe("+6737123456");
    expect(parsed.address).toBeNull();
  });
  it("rejects a bad WhatsApp number", () => {
    const r = businessInputSchema.safeParse({ ...valid, whatsapp_number: "123" });
    expect(r.success).toBe(false);
  });
  it("rejects unknown categories and currencies", () => {
    expect(businessInputSchema.safeParse({ ...valid, category: "casino" }).success).toBe(false);
    expect(businessInputSchema.safeParse({ ...valid, currency: "USD" }).success).toBe(false);
  });
  it("rejects malformed hours", () => {
    const hours = { ...defaultHours(), mon: [{ open: "7am", close: "2pm" }] };
    expect(businessInputSchema.safeParse({ ...valid, opening_hours: hours }).success).toBe(false);
  });
  it("lowercases slugs", () => {
    expect(businessInputSchema.parse({ ...valid, slug: "Warung-Demo" }).slug).toBe("warung-demo");
  });
});

describe("inviteSchema", () => {
  it("normalises email", () => {
    expect(inviteSchema.parse({ email: "  Staff@Example.COM " }).email).toBe("staff@example.com");
  });
  it("rejects invalid email", () => {
    expect(inviteSchema.safeParse({ email: "nope" }).success).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("allows same-site paths", () => {
    expect(safeNextPath("/invite/abc")).toBe("/invite/abc");
    expect(safeNextPath("http://localhost:3000/app?x=1")).toBe("/app?x=1");
  });
  it("blocks open redirects", () => {
    expect(safeNextPath("https://evil.com/app")).toBe("/app");
    expect(safeNextPath("//evil.com")).toBe("/app");
    expect(safeNextPath(null)).toBe("/app");
  });
});

describe("businessInputSchema round trip", () => {
  it("accepts its own parsed output (client sends transformed values to the server)", () => {
    const once = businessInputSchema.parse(valid);
    expect(businessInputSchema.parse(once)).toEqual(once);
  });
});
