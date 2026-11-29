import { expect, test } from "@playwright/test";
import { getMagicLink, signIn, uniqueEmail } from "./helpers";

test("owner invites staff, staff accepts, owner removes staff", async ({ browser }) => {
  const staffEmail = uniqueEmail("staff");

  // Owner (seeded) sends an invite.
  const ownerCtx = await browser.newContext();
  const owner = await ownerCtx.newPage();
  await signIn(owner, "owner@warungdemo.test");
  await expect(owner.getByRole("heading", { name: /Welcome/ })).toBeVisible();
  await owner.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "More" }).click();
  await owner.getByRole("link", { name: /Team/ }).click();
  await owner.getByLabel("Staff email").fill(staffEmail);
  const sentAt = Date.now();
  await owner.getByRole("button", { name: "Send invite" }).click();
  await expect(owner.getByText(`Invite sent to ${staffEmail}`)).toBeVisible();
  const inviteUrl = (await owner.getByTestId("invite-link").textContent())!.trim();
  await expect(owner.getByTestId("invite-list")).toContainText(staffEmail);

  // A signed-out visitor to the invite link is asked to sign in first.
  const staffCtx = await browser.newContext();
  const staff = await staffCtx.newPage();
  await staff.goto(inviteUrl);
  await expect(staff.getByRole("link", { name: "Sign in to accept" })).toBeVisible();

  // Staff taps the link in the invite email: signed in and back on the invite page.
  await staff.goto(await getMagicLink(staffEmail, sentAt));
  await expect(staff).toHaveURL(new RegExp(`${new URL(inviteUrl).pathname}$`));
  await expect(staff.getByText("Join Warung Demo as staff?")).toBeVisible();
  await staff.getByRole("button", { name: "Accept invite" }).click();
  await expect(staff.getByRole("banner").getByText("Staff")).toBeVisible();

  // Staff cannot edit business settings.
  await staff.goto(staff.url() + "/settings/business");
  await expect(staff.getByText("Only the owner can change these settings.")).toBeVisible();
  await expect(staff.getByRole("button", { name: "Save changes" })).toHaveCount(0);

  // Owner removes staff.
  await owner.reload();
  owner.once("dialog", (d) => d.accept());
  await owner.getByRole("button", { name: `Remove ${staffEmail}` }).click();
  await expect(owner.getByTestId("team-list")).not.toContainText(staffEmail);

  // Staff loses access.
  await staff.reload();
  await expect(staff.getByRole("heading", { name: "Page not found" })).toBeVisible();

  await ownerCtx.close();
  await staffCtx.close();
});
