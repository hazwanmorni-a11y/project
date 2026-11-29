import { describe, expect, it } from "vitest";
import { buildWaLink, ClickToChatAdapter, MockAdapter, greetingMessage } from "@/lib/whatsapp";

function decodedText(url: string): string {
  return new URL(url).searchParams.get("text") ?? "";
}

describe("buildWaLink", () => {
  it("uses digits only for the number", () => {
    expect(buildWaLink("+673 712 3456")).toBe("https://wa.me/6737123456");
  });
  it("defaults local numbers to +673", () => {
    expect(buildWaLink("7123456", "Hi")).toBe("https://wa.me/6737123456?text=Hi");
  });
  it("encodes reserved URL characters", () => {
    const url = buildWaLink("7123456", "Nasi & teh? 50% off #promo +1 = 2/2");
    expect(url).toContain("Nasi%20%26%20teh%3F%2050%25%20off%20%23promo%20%2B1%20%3D%202%2F2");
    expect(decodedText(url)).toBe("Nasi & teh? 50% off #promo +1 = 2/2");
  });
  it("encodes emojis as UTF-8", () => {
    const url = buildWaLink("7123456", "Terima kasih 🙏🍛");
    expect(url).toContain("%F0%9F%99%8F%F0%9F%8D%9B");
    expect(decodedText(url)).toBe("Terima kasih 🙏🍛");
  });
  it("encodes line breaks as %0A and normalises CRLF", () => {
    const url = buildWaLink("7123456", "Line 1\r\nLine 2\nLine 3\rLine 4");
    expect(url).toContain("Line%201%0ALine%202%0ALine%203%0ALine%204");
    expect(url).not.toContain("%0D");
  });
  it("keeps Malay and accented text", () => {
    expect(decodedText(buildWaLink("7123456", "Selamat pagi, café"))).toBe("Selamat pagi, café");
  });
  it("omits text when the message is blank", () => {
    expect(buildWaLink("7123456", "   ")).toBe("https://wa.me/6737123456");
  });
  it("throws on invalid numbers", () => {
    expect(() => buildWaLink("123", "Hi")).toThrow(/Invalid WhatsApp number/);
  });
});

describe("adapters", () => {
  it("ClickToChatAdapter returns a link", async () => {
    const result = await new ClickToChatAdapter().sendText({
      to: "+6737123456",
      text: greetingMessage("Warung Demo"),
    });
    expect(result.kind).toBe("link");
    if (result.kind === "link") expect(decodedText(result.url)).toContain("Hi Warung Demo! 👋\n");
  });
  it("ClickToChatAdapter reports invalid numbers instead of throwing", async () => {
    const result = await new ClickToChatAdapter().sendText({ to: "x", text: "Hi" });
    expect(result.kind).toBe("failed");
  });
  it("MockAdapter records sent messages", async () => {
    const mock = new MockAdapter();
    const result = await mock.sendText({ to: "+6737123456", text: "Hello" });
    expect(result).toEqual({ kind: "sent", messageId: "mock-1" });
    expect(mock.sent).toHaveLength(1);
    expect(mock.sent[0].text).toBe("Hello");
    mock.reset();
    expect(mock.sent).toHaveLength(0);
  });
});

describe("buildWaShareLink", () => {
  it("builds a recipient-less share link", async () => {
    const { buildWaShareLink } = await import("@/lib/whatsapp");
    const url = buildWaShareLink("Order here:\nhttps://niagaku.app/b/warung-demo?x=1&y=2");
    expect(url.startsWith("https://wa.me/?text=")).toBe(true);
    expect(new URL(url).searchParams.get("text")).toBe(
      "Order here:\nhttps://niagaku.app/b/warung-demo?x=1&y=2",
    );
  });
});
