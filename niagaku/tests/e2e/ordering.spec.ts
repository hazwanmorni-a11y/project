import { expect, test, type Page } from "@playwright/test";
import { ALWAYS_CLOSED, ALWAYS_OPEN, admin, randomPhone, setDemoHours } from "./admin";
import { signIn } from "./helpers";

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await setDemoHours(ALWAYS_OPEN);
});

/** Stub wa.me so tests never leave for the real WhatsApp, and capture the link. */
async function captureWhatsApp(page: Page) {
  await page.route("https://wa.me/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "<title>WhatsApp</title>" }),
  );
}

test("customer orders 2 nasi katok with extra sambal; owner sees it live and notifies", async ({
  browser,
}) => {
  // Owner is watching the orders board.
  const ownerCtx = await browser.newContext();
  const owner = await ownerCtx.newPage();
  await signIn(owner, "owner@warungdemo.test");
  await owner.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Orders" }).click();
  await expect(owner.getByText("Live: new orders appear automatically")).toBeVisible({ timeout: 15_000 });

  // Customer orders on the public page.
  const customerCtx = await browser.newContext();
  const customer = await customerCtx.newPage();
  await captureWhatsApp(customer);
  await customer.goto("/b/warung-demo");
  await customer.getByRole("button", { name: "Add Nasi Katok Ayam", exact: true }).click();
  await customer.getByLabel("Extra sambal").check();
  await customer.getByRole("button", { name: "Increase quantity" }).click();
  await customer.getByRole("button", { name: "Add · B$4.00" }).click();
  await expect(customer.getByTestId("view-cart")).toContainText("B$4.00");
  await customer.getByTestId("view-cart").click();
  await expect(customer.getByTestId("cart-total")).toHaveText("B$4.00");
  await customer.getByLabel("Your name").fill("E2E Customer");
  await customer.getByLabel("WhatsApp number").fill(randomPhone());
  await customer.getByLabel("Notes for the shop").fill("Kurang pedas");

  const waRequest = customer.waitForRequest(/^https:\/\/wa\.me\//);
  await customer.getByRole("button", { name: "Send order on WhatsApp · B$4.00" }).click();
  const waUrl = new URL((await waRequest).url());

  expect(waUrl.pathname).toBe("/6737123456");
  const message = waUrl.searchParams.get("text")!;
  const orderNo = /\*New order (WD-\d{4,})\*/.exec(message)![1];
  expect(message).toContain(
    "Warung Demo\n\n2 × Nasi Katok Ayam — B$4.00\n   ↳ Sambal: Extra sambal (+B$0.50)\n",
  );
  expect(message).toContain("*Total: B$4.00*\n🛍️ Pickup\n👤 E2E Customer\n📝 Kurang pedas");
  const statusUrl = /Order status: (\S+)/.exec(message)![1];

  // Owner sees the order appear without reloading.
  await expect(owner.getByTestId("new-order-toast")).toContainText(`New order ${orderNo} from E2E Customer`);
  const card = owner.locator(`[data-order-no="${orderNo}"]`);
  await expect(card).toBeVisible();
  await card.click();
  await owner.getByRole("button", { name: "Ready", exact: true }).click();
  await expect(owner.getByText("Status saved. Tap the green button")).toBeVisible();
  const notify = await owner.getByTestId("notify-whatsapp").getAttribute("href");
  const notifyText = new URL(notify!).searchParams.get("text")!;
  expect(notifyText).toContain(`Hi E2E Customer, your order ${orderNo} is ready for pickup 🎉`);
  expect(notifyText).toContain(statusUrl);

  // Customer status page shows the new status.
  await customer.goto(statusUrl);
  await expect(customer.getByRole("heading", { name: `Order ${orderNo}` })).toBeVisible();
  await expect(customer.locator('[data-status="ready"]')).toBeVisible();

  // The order is stored with the snapshot price.
  const { data } = await admin
    .from("orders")
    .select("subtotal_cents, status")
    .eq("order_no", orderNo)
    .single();
  expect(data).toEqual({ subtotal_cents: 400, status: "ready" });

  await ownerCtx.close();
  await customerCtx.close();
});

test("sold-out products cannot be added", async ({ page }) => {
  await page.goto("/b/warung-demo");
  await expect(page.getByRole("button", { name: "Nasi Katok Daging, Sold out" })).toBeDisabled();
});

test("owner adds a product with an option; staff-style sold-out toggle hides it from ordering", async ({
  page,
}) => {
  const name = `E2E Roti ${Date.now().toString(36)}`;
  await signIn(page, "owner@warungdemo.test");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Products" }).click();
  await page.getByRole("link", { name: "Add product" }).click();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Price (B$)").fill("2.5");
  await page.getByRole("button", { name: "Add option group" }).click();
  await page.getByLabel("Group name").fill("Size");
  await page.getByLabel("Choice 1 name").fill("Large");
  await page.getByLabel("Choice 1 price change").fill("1");
  await page.getByRole("button", { name: "Create product" }).click();
  await expect(page.getByTestId("product-row").filter({ hasText: name })).toContainText("B$2.50");

  const shop = await page.context().newPage();
  await shop.goto("/b/warung-demo");
  await shop.getByRole("button", { name: `Add ${name}` }).click();
  await shop.getByLabel(/Large/).check();
  await expect(shop.getByRole("button", { name: "Add · B$3.50" })).toBeVisible();

  await page.getByRole("switch", { name: `${name} available` }).click({ force: true });
  await expect(page.getByTestId("product-row").filter({ hasText: name })).toContainText("Sold out");
  await expect
    .poll(
      async () =>
        (await admin.from("products").select("is_available").eq("name", name).single()).data?.is_available,
    )
    .toBe(false);
  await shop.reload();
  await expect(shop.getByRole("button", { name: `${name}, Sold out` })).toBeDisabled();

  // Clean up: archive the test product.
  await admin.from("products").update({ archived_at: new Date().toISOString() }).eq("name", name);
});

test("checkout is blocked while the shop is closed", async ({ page }) => {
  await setDemoHours(ALWAYS_CLOSED);
  try {
    await page.goto("/b/warung-demo");
    await expect(page.getByTestId("open-status")).toHaveText("Closed now");
    await page.getByRole("button", { name: "Add Kopi O" }).click();
    await page.getByRole("button", { name: "Add · B$1.00" }).click();
    await page.getByTestId("view-cart").click();
    await expect(page.getByText("The shop is closed right now")).toBeVisible();
    await expect(page.getByRole("button", { name: /Send order on WhatsApp/ })).toBeDisabled();
  } finally {
    await setDemoHours(ALWAYS_OPEN);
  }
});
