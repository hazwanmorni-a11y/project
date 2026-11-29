import { expect, test } from "@playwright/test";
import { signIn, uniqueEmail } from "./helpers";

test("new owner signs up with a magic link and completes onboarding on a phone", async ({ page }) => {
  const email = uniqueEmail("owner");
  const name = `Kopi Test ${Date.now().toString(36)}`;

  await signIn(page, email);
  await expect(page).toHaveURL(/\/onboarding$/);

  // Step 1: basics (slug is generated from the name)
  await page.getByLabel("Business name").fill(name);
  await expect(page.getByLabel("Shop link name")).toHaveValue(name.toLowerCase().replace(/ /g, "-"));
  await page.getByLabel("Category").selectOption("cafe");
  await page.getByRole("button", { name: "Next" }).click();

  // Step 2: WhatsApp validation
  await page.getByLabel("WhatsApp number").fill("123");
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Enter a valid WhatsApp number")).toBeVisible();
  await page.getByLabel("WhatsApp number").fill("712 3456");
  await page.getByRole("button", { name: "Next" }).click();

  // Step 3: currency + hours
  await expect(page.getByLabel("Currency")).toHaveValue("BND");
  await page.getByRole("button", { name: "Create business" }).click();

  // Step 4: logo (optional) then dashboard
  await expect(page.getByText("Your business is ready!")).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles("public/icons/icon-512.png");
  await expect(page.getByRole("img", { name: "Business logo" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("img", { name: "Business logo" })).toHaveAttribute(
    "src",
    /\/storage\/v1\/object\/public\/logos\/[0-9a-f-]{36}\/logo-[a-z0-9]+\.webp$/,
  );
  await page.getByRole("button", { name: "Go to dashboard" }).click();
  await expect(page.getByRole("heading", { name: "Welcome!" })).toBeVisible();
  await expect(page.getByTestId("shop-link")).toContainText(`/b/${name.toLowerCase().replace(/ /g, "-")}`);

  // Mobile bottom navigation works; a new shop has no orders yet; later phases show placeholders.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Orders" }).click();
  await expect(page.getByText("No orders on this day yet.")).toBeVisible();
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Bookings" }).click();
  await expect(page.getByText("Coming in Phase 2").first()).toBeVisible();
});

test("protected pages redirect to sign-in", async ({ page }) => {
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login\?next=%2Fapp/);
});
