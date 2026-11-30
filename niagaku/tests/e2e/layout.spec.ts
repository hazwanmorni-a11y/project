import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

async function noHorizontalOverflow(page: import("@playwright/test").Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Runs on a phone (412px) and desktop (1280px): no horizontal scroll on main screens. */
for (const path of ["/", "/login", "/b/warung-demo", "/offline"]) {
  test(`no horizontal scroll on ${path}`, async ({ page }) => {
    await page.goto(path);
    await noHorizontalOverflow(page);
  });
}

test("no horizontal scroll on signed-in screens", async ({ page }) => {
  await signIn(page, "owner@warungdemo.test");
  await page.waitForURL(/\/app\/[0-9a-f-]+$/);
  const base = page.url();
  for (const path of [
    "",
    "/orders",
    "/products",
    "/products/new",
    "/share",
    "/settings",
    "/settings/business",
    "/settings/team",
    "/settings/schedule",
    "/today",
    "/prep",
  ]) {
    await page.goto(base + path);
    await expect(page.locator("main h1").first()).toBeVisible();
    await noHorizontalOverflow(page);
  }
});

test("no horizontal scroll on appointment screens (Gunting Demo)", async ({ page }) => {
  await signIn(page, "owner@warungdemo.test", undefined, "Gunting Demo");
  const base = page.url();
  for (const path of ["", "/bookings", "/bookings?view=week", "/services", "/today", "/settings/schedule"]) {
    await page.goto(base + path);
    await expect(page.locator("main h1").first()).toBeVisible();
    await noHorizontalOverflow(page);
  }
  for (const path of ["/b/gunting-demo", "/b/gunting-demo/book"]) {
    await page.goto(path);
    await noHorizontalOverflow(page);
  }
});
