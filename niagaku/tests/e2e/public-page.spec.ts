import { expect, test } from "@playwright/test";

test("public page works without login and opens WhatsApp with a greeting", async ({ page }) => {
  await page.goto("/b/warung-demo");
  await expect(page.getByRole("heading", { name: "Warung Demo" })).toBeVisible();
  await expect(page.getByText("Food seller")).toBeVisible();
  await expect(page.getByText("Jalan Pretty, Kuala Belait")).toBeVisible();
  await expect(page.getByTestId("open-status")).toHaveText(/Open now|Closed now/);

  const href = await page.getByTestId("whatsapp-button").getAttribute("href");
  expect(href).toMatch(/^https:\/\/wa\.me\/6737123456\?text=/);
  const text = new URL(href!).searchParams.get("text");
  expect(text).toBe("Hi Warung Demo! 👋\nI found you on NiagaKu and would like to ask something.");
});

test("unknown or private businesses return 404", async ({ page }) => {
  const res = await page.goto("/b/does-not-exist");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});
