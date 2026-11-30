import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { ALWAYS_CLOSED, ALWAYS_OPEN, admin, randomPhone, setDemoHours } from "./admin";
import { signIn } from "./helpers";

test.describe.configure({ mode: "serial" });

async function stubWhatsApp(ctx: BrowserContext) {
  await ctx.route("https://wa.me/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "<title>WhatsApp</title>" }),
  );
}

/** Click day chips until free times appear; return the first time button. */
async function firstFreeTime(page: Page, group: string, fromDay = 0) {
  const days = page.getByRole("group", { name: group }).getByRole("button");
  await expect(days.first()).toBeVisible(); // chips load asynchronously
  const count = await days.count();
  for (let i = fromDay; i < count; i++) {
    await days.nth(i).click();
    const times = page.getByRole("radiogroup", { name: /time/i }).getByRole("radio");
    try {
      await expect(times.first()).toBeVisible({ timeout: 3000 });
      return times;
    } catch {
      // no free times on this day; try the next
    }
  }
  throw new Error("No free times in the next days");
}

test("closed shop: no order-now, but a pre-order for a pickup time works end to end", async ({ browser }) => {
  await setDemoHours(ALWAYS_CLOSED);
  try {
    const ctx = await browser.newContext();
    await stubWhatsApp(ctx);
    const customer = await ctx.newPage();
    await customer.goto("/b/warung-demo");
    await expect(customer.getByTestId("open-status")).toHaveText("Closed now");
    await expect(customer.getByText("you can pre-order for a later pickup time")).toBeVisible();
    await customer.getByRole("button", { name: "Add Kopi O" }).click();
    await customer.getByRole("button", { name: "Add · B$1.00" }).click();
    await customer.getByTestId("view-cart").click();
    await expect(customer.getByText("Choose a pickup time:")).toBeVisible();
    await expect(customer.getByText("As soon as possible")).toHaveCount(0);

    const times = await firstFreeTime(customer, "Day");
    const label = (await times.first().innerText()).split("\n")[0];
    await times.first().click();
    await customer.getByLabel("Your name").fill("Pre-order E2E");
    await customer.getByLabel("WhatsApp number").fill(randomPhone());
    const wa = customer.waitForRequest(/^https:\/\/wa\.me\//);
    await customer.getByRole("button", { name: /Send order on WhatsApp/ }).click();
    const message = new URL((await wa).url()).searchParams.get("text")!;
    expect(message).toContain(`🛍️ Pickup\n🕒 `);
    expect(message).toContain(label); // the time the customer picked, in Brunei time
    const orderNo = /\*New order (WD-\d+)\*/.exec(message)![1];
    const statusUrl = /Order status: (\S+)/.exec(message)![1];

    await customer.goto(statusUrl);
    await expect(customer.getByTestId("pickup-time")).toContainText(label);

    const { data: order } = await admin
      .from("orders")
      .select("order_date, scheduled_for")
      .eq("order_no", orderNo)
      .single();
    expect(order!.scheduled_for).not.toBeNull();

    // Owner sees it on the pickup day and in the prep summary.
    const owner = await ctx.newPage();
    await signIn(owner, "owner@warungdemo.test");
    const base = owner.url();
    await owner.goto(`${base}/orders?date=${order!.order_date}`);
    await expect(owner.locator(`[data-order-no="${orderNo}"]`).getByTestId("pickup-time")).toContainText(
      label,
    );
    await owner.goto(`${base}/prep?date=${order!.order_date}`);
    await expect(owner.getByTestId("prep-table")).toContainText("Kopi O");
    await ctx.close();
  } finally {
    await setDemoHours(ALWAYS_OPEN);
  }
});

test("customer books a haircut, owner confirms and sends the reminder, customer reschedules", async ({
  browser,
}) => {
  // Customer books online.
  const customerCtx = await browser.newContext();
  await stubWhatsApp(customerCtx);
  const customer = await customerCtx.newPage();
  await customer.goto("/b/gunting-demo");
  await customer.getByTestId("book-button").click();
  await customer.getByRole("radio", { name: /^Haircut 30 min/ }).click();
  await customer.getByRole("radio", { name: "Rizal" }).click();
  // From tomorrow, so the booking is outside the 2-hour change cut-off.
  const times = await firstFreeTime(customer, "Day", 1);
  const picked = await times.first().innerText();
  await times.first().click();
  await expect(customer.getByTestId("booking-summary")).toContainText(picked);
  await customer.getByLabel("Your name").fill("Booking E2E");
  await customer.getByLabel("WhatsApp number").fill(randomPhone());
  const wa = customer.waitForRequest(/^https:\/\/wa\.me\//);
  await customer.getByRole("button", { name: "Book and send on WhatsApp" }).click();
  const message = new URL((await wa).url()).searchParams.get("text")!;
  expect(message).toContain("📅 *New booking GD-B");
  expect(message).toContain("Haircut (30 min) — B$8.00");
  expect(message).toContain(`, ${picked}\n💈 With: Rizal`);
  const bookingNo = /\*New booking (GD-B\d+)\*/.exec(message)![1];
  const manageUrl = /Manage booking: (\S+)/.exec(message)![1];

  await customer.goto(manageUrl);
  await expect(customer.locator('[data-status="pending"]')).toBeVisible();

  // Owner confirms from the calendar.
  const ownerCtx = await browser.newContext();
  await stubWhatsApp(ownerCtx);
  const owner = await ownerCtx.newPage();
  await signIn(owner, "owner@warungdemo.test", undefined, "Gunting Demo");
  const base = owner.url();
  const { data: row } = await admin
    .from("bookings")
    .select("booking_date")
    .eq("booking_no", bookingNo)
    .single();
  await owner.goto(`${base}/bookings?date=${row!.booking_date}`);
  await owner.locator(`[data-booking-no="${bookingNo}"]`).click();
  await owner.getByRole("button", { name: "Confirmed", exact: true }).click();
  await expect(owner.getByText("Saved. Tap the green button")).toBeVisible();
  const notify = new URL((await owner.getByTestId("booking-notify").getAttribute("href"))!).searchParams.get(
    "text",
  )!;
  expect(notify).toContain(`your booking ${bookingNo} for Haircut with Rizal on`);
  expect(notify).toContain("is confirmed ✅");

  // The confirmation is due on the Today screen; Send marks it sent.
  await owner.goto(`${base}/today`);
  const due = owner
    .getByTestId("due-message")
    .filter({ hasText: "Booking E2E" })
    .filter({ hasText: "Booking confirmation" });
  await expect(due).toBeVisible();
  const popup = owner.waitForEvent("popup");
  await due.getByRole("link", { name: "Send on WhatsApp" }).click();
  await (await popup).close();
  await expect(due).toHaveCount(0);
  await expect
    .poll(async () => {
      const { data } = await admin
        .from("scheduled_messages")
        .select("status, bookings!inner(booking_no)")
        .eq("bookings.booking_no", bookingNo)
        .eq("template_key", "booking_confirmed")
        .single();
      return data?.status;
    })
    .toBe("sent");

  // Customer reschedules from their booking page.
  await customer.reload();
  await expect(customer.locator('[data-status="confirmed"]')).toBeVisible();
  await customer.getByRole("button", { name: "Change time" }).click();
  const newTimes = await firstFreeTime(customer, "Day", 1);
  const target = newTimes.nth(1);
  const newLabel = await target.innerText();
  await target.click();
  await customer.getByRole("button", { name: "Move my booking" }).click();
  await expect(customer.getByTestId("notify-business")).toBeVisible();
  const change = new URL(
    (await customer.getByTestId("notify-business").getAttribute("href"))!,
  ).searchParams.get("text")!;
  expect(change).toContain(`I moved my booking ${bookingNo} (Haircut) to`);
  await expect(customer.getByTestId("booking-when")).toContainText(newLabel);

  await customerCtx.close();
  await ownerCtx.close();
});
