import { expect, test } from "@playwright/test";

/** Runs on both 375px-class phone and 1280px desktop: no horizontal overflow on main screens. */
for (const path of ["/", "/login", "/b/warung-demo", "/offline"]) {
  test(`no horizontal scroll on ${path}`, async ({ page }) => {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
