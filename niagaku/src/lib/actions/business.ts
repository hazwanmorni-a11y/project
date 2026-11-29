"use server";

import { revalidatePath } from "next/cache";
import { getBusinessContext, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { businessInputSchema, logoPathSchema, slugSchema } from "@/lib/validation/business";
import { dbError, fail, fromZodError, type ActionResult } from "./result";

export async function checkSlugAction(slug: string): Promise<ActionResult<{ available: boolean }>> {
  await requireUser();
  const parsed = slugSchema.safeParse(slug);
  if (!parsed.success) return fromZodError(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("is_slug_available", { p_slug: parsed.data });
  if (error) return dbError(error);
  return { ok: true, available: Boolean(data) };
}

export async function createBusinessAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  await requireUser("/onboarding");
  const parsed = businessInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_business", {
    p_name: v.name,
    p_slug: v.slug,
    p_category: v.category,
    p_whatsapp_number: v.whatsapp_number,
    p_currency: v.currency,
    p_timezone: v.timezone,
    p_address: v.address ?? undefined,
    p_opening_hours: v.opening_hours,
    p_is_public: v.is_public,
  });
  if (error || !data) return dbError(error);
  revalidatePath("/app", "layout");
  return { ok: true, id: data };
}

export async function updateBusinessAction(businessId: string, input: unknown): Promise<ActionResult> {
  const ctx = await getBusinessContext(businessId);
  if (ctx.role !== "owner") return fail("Only the owner can change business settings.");
  const parsed = businessInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase
    .from("businesses")
    .update({ ...parsed.data, address: parsed.data.address })
    .eq("id", businessId);
  if (error) return dbError(error);
  revalidatePath(`/app/${businessId}`, "layout");
  revalidatePath(`/b/${parsed.data.slug}`);
  if (parsed.data.slug !== ctx.business.slug) revalidatePath(`/b/${ctx.business.slug}`);
  return { ok: true };
}

export async function setLogoAction(
  businessId: string,
  path: string,
): Promise<ActionResult<{ url: string }>> {
  const ctx = await getBusinessContext(businessId);
  if (ctx.role !== "owner") return fail("Only the owner can change the logo.");
  const parsed = logoPathSchema.safeParse(path);
  if (!parsed.success || !path.startsWith(`${businessId}/`)) return fail("Invalid logo upload.");
  const supabase = await createClient();
  const url = supabase.storage.from("logos").getPublicUrl(parsed.data).data.publicUrl;
  const { error } = await supabase.from("businesses").update({ logo_url: url }).eq("id", businessId);
  if (error) return dbError(error);
  revalidatePath(`/app/${businessId}`, "layout");
  revalidatePath(`/b/${ctx.business.slug}`);
  return { ok: true, url };
}
