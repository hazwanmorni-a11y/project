"use server";

import { revalidatePath } from "next/cache";
import { createClient as createStatelessClient } from "@supabase/supabase-js";
import { getBusinessContext, requireUser } from "@/lib/auth";
import { siteUrl } from "@/lib/site";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { inviteSchema } from "@/lib/validation/business";
import { dbError, fail, fromZodError, type ActionResult } from "./result";

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Owner invites staff by email. The invite link is returned so the owner can also
 * share it on WhatsApp; an email with a sign-in link to the invite is sent too.
 */
export async function inviteStaffAction(
  businessId: string,
  input: unknown,
): Promise<ActionResult<{ inviteUrl: string; emailSent: boolean }>> {
  const ctx = await getBusinessContext(businessId);
  if (ctx.role !== "owner") return fail("Only the owner can invite staff.");
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const supabase = await createClient();
  const { data: token, error } = await supabase.rpc("create_invite", {
    p_business_id: businessId,
    p_email: parsed.data.email,
  });
  if (error || !token) return dbError(error);

  const inviteUrl = `${siteUrl()}/invite/${token}`;

  // Stateless client: does not touch the owner's session cookies.
  const mailer = createStatelessClient(supabaseUrl(), supabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, flowType: "implicit" },
  });
  const { error: mailError } = await mailer.auth.signInWithOtp({
    email: parsed.data.email,
    options: { emailRedirectTo: inviteUrl, shouldCreateUser: true },
  });
  if (mailError) console.warn("Invite email not sent", mailError.message);

  revalidatePath(`/app/${businessId}/settings/team`);
  return { ok: true, inviteUrl, emailSent: !mailError };
}

export async function revokeInviteAction(businessId: string, inviteId: string): Promise<ActionResult> {
  const ctx = await getBusinessContext(businessId);
  if (ctx.role !== "owner") return fail("Only the owner can revoke invites.");
  if (!UUID.test(inviteId)) return fail("Invalid invite.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_invite", { p_invite_id: inviteId });
  if (error) return dbError(error);
  revalidatePath(`/app/${businessId}/settings/team`);
  return { ok: true };
}

export async function removeMemberAction(businessId: string, userId: string): Promise<ActionResult> {
  const ctx = await getBusinessContext(businessId);
  if (ctx.role !== "owner") return fail("Only the owner can remove staff.");
  if (!UUID.test(userId)) return fail("Invalid member.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_member", { p_business_id: businessId, p_user_id: userId });
  if (error) return dbError(error);
  revalidatePath(`/app/${businessId}/settings/team`);
  return { ok: true };
}

export async function acceptInviteAction(token: string): Promise<ActionResult<{ businessId: string }>> {
  await requireUser(`/invite/${token}`);
  if (!/^[0-9a-f]{48}$/.test(token)) return fail("This invite link is not valid.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_invite", { p_token: token });
  if (error || !data) return dbError(error);
  revalidatePath("/app", "layout");
  return { ok: true, businessId: data };
}
