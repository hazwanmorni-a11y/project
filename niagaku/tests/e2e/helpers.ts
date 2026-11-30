import { expect, type Page } from "@playwright/test";

const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

type MailpitSummary = { ID: string; Created: string };

export function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@e2e.test`;
}

/** Wait for the newest email to `to` received after `since` and return its sign-in link. */
export async function getMagicLink(to: string, since: number): Promise<string> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
    const body = (await res.json()) as { messages: MailpitSummary[] };
    const fresh = body.messages.find((m) => new Date(m.Created).getTime() >= since - 2000);
    if (fresh) {
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${fresh.ID}`)).json()) as { HTML: string };
      const match = /href="([^"]*\/auth\/confirm\?[^"]+)"/.exec(msg.HTML);
      if (!match) throw new Error("No sign-in link in email");
      return match[1].replace(/&amp;/g, "&");
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No email for ${to}`);
}

/**
 * Sign in through the real magic-link flow. Owners of several businesses land on
 * the business chooser; `business` picks one (default Warung Demo).
 */
export async function signIn(
  page: Page,
  email: string,
  next?: string,
  business = "Warung Demo",
): Promise<void> {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  const since = Date.now();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send sign-in link" }).click();
  await expect(page.getByText(`We sent a sign-in link to ${email}`)).toBeVisible();
  const link = await getMagicLink(email, since);
  await page.goto(link);
  if (new URL(page.url()).pathname === "/app") {
    const choice = page.getByRole("link", { name: new RegExp(business) });
    if (await choice.isVisible().catch(() => false)) {
      await choice.click();
      await page.waitForURL(/\/app\/[0-9a-f-]+$/);
    }
  }
}
