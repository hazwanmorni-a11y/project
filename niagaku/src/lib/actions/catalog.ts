"use server";

import { revalidatePath } from "next/cache";
import { getBusinessContext } from "@/lib/auth";
import { supabaseUrl } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { categoryNameSchema, productSchema } from "@/lib/validation/product";
import { dbError, fail, fromZodError, type ActionResult } from "./result";

const UUID = /^[0-9a-f-]{36}$/i;

async function ownerOnly(businessId: string) {
  const ctx = await getBusinessContext(businessId);
  if (ctx.role !== "owner") return { ctx, denied: fail("Only the owner can change the menu.") };
  return { ctx, denied: null };
}

function refresh(businessId: string, slug: string) {
  revalidatePath(`/app/${businessId}/products`, "layout");
  revalidatePath(`/b/${slug}`);
}

export async function saveProductAction(
  businessId: string,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const { ctx, denied } = await ownerOnly(businessId);
  if (denied) return denied;
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const p = parsed.data;

  // Only accept images uploaded to this business's folder in our bucket.
  const imagePrefix = `${supabaseUrl()}/storage/v1/object/public/product-images/${businessId}/`;
  if (p.image_url && !p.image_url.startsWith(imagePrefix))
    return fail("Invalid image.", { image_url: "Invalid image" });

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_product", {
    p_business_id: businessId,
    p_product: {
      id: p.id ?? "",
      name: p.name,
      description: p.description,
      price_cents: p.price,
      category_id: p.category_id ?? "",
      image_url: p.image_url ?? "",
      is_available: p.is_available,
      daily_limit: p.daily_limit ?? "",
    },
    p_options: p.options.map((o) => ({
      group_name: o.group_name,
      required: o.required,
      max_choices: o.max_choices,
      choices: o.choices.map((c) => ({ id: c.id, label: c.label, price_delta_cents: c.price_delta })),
    })),
  });
  if (error || !data) return dbError(error);
  refresh(businessId, ctx.business.slug);
  return { ok: true, id: data };
}

export async function archiveProductAction(businessId: string, productId: string): Promise<ActionResult> {
  const { ctx, denied } = await ownerOnly(businessId);
  if (denied) return denied;
  if (!UUID.test(productId)) return fail("Invalid product.");
  const supabase = await createClient();
  const { error } = await supabase
    .from("products")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", productId)
    .eq("business_id", businessId);
  if (error) return dbError(error);
  refresh(businessId, ctx.business.slug);
  return { ok: true };
}

/** Owners and staff can mark items sold out. */
export async function setAvailabilityAction(
  businessId: string,
  productId: string,
  available: boolean,
): Promise<ActionResult> {
  const ctx = await getBusinessContext(businessId);
  if (!UUID.test(productId)) return fail("Invalid product.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_product_availability", {
    p_product_id: productId,
    p_available: Boolean(available),
  });
  if (error) return dbError(error);
  refresh(businessId, ctx.business.slug);
  return { ok: true };
}

export async function reorderProductsAction(businessId: string, ids: string[]): Promise<ActionResult> {
  const { ctx, denied } = await ownerOnly(businessId);
  if (denied) return denied;
  if (!Array.isArray(ids) || ids.length > 500 || !ids.every((id) => UUID.test(id)))
    return fail("Invalid order.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("reorder_products", { p_business_id: businessId, p_ids: ids });
  if (error) return dbError(error);
  refresh(businessId, ctx.business.slug);
  return { ok: true };
}

export async function reorderCategoriesAction(businessId: string, ids: string[]): Promise<ActionResult> {
  const { ctx, denied } = await ownerOnly(businessId);
  if (denied) return denied;
  if (!Array.isArray(ids) || ids.length > 100 || !ids.every((id) => UUID.test(id)))
    return fail("Invalid order.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("reorder_categories", { p_business_id: businessId, p_ids: ids });
  if (error) return dbError(error);
  refresh(businessId, ctx.business.slug);
  return { ok: true };
}

export async function saveCategoryAction(
  businessId: string,
  input: { id?: string | null; name: unknown },
): Promise<ActionResult<{ id: string }>> {
  const { ctx, denied } = await ownerOnly(businessId);
  if (denied) return denied;
  const name = categoryNameSchema.safeParse(input.name);
  if (!name.success) return fromZodError(name.error);
  const supabase = await createClient();
  if (input.id) {
    if (!UUID.test(input.id)) return fail("Invalid category.");
    const { error } = await supabase
      .from("categories")
      .update({ name: name.data })
      .eq("id", input.id)
      .eq("business_id", businessId);
    if (error) return dbError(error);
    refresh(businessId, ctx.business.slug);
    return { ok: true, id: input.id };
  }
  const { data: last } = await supabase
    .from("categories")
    .select("sort_order")
    .eq("business_id", businessId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data, error } = await supabase
    .from("categories")
    .insert({ business_id: businessId, name: name.data, sort_order: (last?.sort_order ?? -1) + 1 })
    .select("id")
    .single();
  if (error || !data) return dbError(error);
  refresh(businessId, ctx.business.slug);
  return { ok: true, id: data.id };
}

/** Deleting a category keeps its products (they become uncategorised). */
export async function deleteCategoryAction(businessId: string, categoryId: string): Promise<ActionResult> {
  const { ctx, denied } = await ownerOnly(businessId);
  if (denied) return denied;
  if (!UUID.test(categoryId)) return fail("Invalid category.");
  const supabase = await createClient();
  const { error } = await supabase
    .from("categories")
    .delete()
    .eq("id", categoryId)
    .eq("business_id", businessId);
  if (error) return dbError(error);
  refresh(businessId, ctx.business.slug);
  return { ok: true };
}
