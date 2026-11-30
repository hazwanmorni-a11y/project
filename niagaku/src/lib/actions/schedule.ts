"use server";

import { revalidatePath } from "next/cache";
import { getBusinessContext } from "@/lib/auth";
import type { OpeningHours } from "@/lib/hours";
import { weekdayToIso } from "@/lib/schedule/dates";
import { createClient } from "@/lib/supabase/server";
import { WEEKDAYS } from "@/lib/time";
import {
  blackoutSchema,
  scheduleSettingsSchema,
  serviceSchema,
  slotRulesSchema,
  workingHoursSchema,
} from "@/lib/validation/schedule";
import { dbError, fail, fromZodError, type ActionResult } from "./result";

const UUID = /^[0-9a-f-]{36}$/i;

async function owner(businessId: string) {
  const ctx = await getBusinessContext(businessId);
  return { ctx, denied: ctx.role === "owner" ? null : fail("Only the owner can change this.") };
}

function refresh(businessId: string, slug: string) {
  revalidatePath(`/app/${businessId}`, "layout");
  revalidatePath(`/b/${slug}`, "layout");
}

export async function saveScheduleSettingsAction(businessId: string, input: unknown): Promise<ActionResult> {
  const { ctx, denied } = await owner(businessId);
  if (denied) return denied;
  const parsed = scheduleSettingsSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("businesses").update(parsed.data).eq("id", businessId);
  if (error) return dbError(error);
  refresh(businessId, ctx.business.slug);
  return { ok: true };
}

/** Replace all slot rules (each rule may cover several weekdays). */
export async function saveSlotRulesAction(businessId: string, input: unknown): Promise<ActionResult> {
  const { ctx, denied } = await owner(businessId);
  if (denied) return denied;
  const parsed = slotRulesSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const rows = parsed.data.flatMap((r) =>
    [...new Set(r.weekdays)].map((weekday) => ({
      business_id: businessId,
      weekday,
      start_time: r.start_time,
      end_time: r.end_time,
      slot_minutes: r.slot_minutes,
      max_orders_per_slot: r.max_orders_per_slot,
      lead_minutes: r.lead_minutes,
      cutoff_time: r.cutoff_time,
      cutoff_days_before: r.cutoff_days_before,
    })),
  );
  const supabase = await createClient();
  const { data: previous } = await supabase.from("slot_rules").select("*").eq("business_id", businessId);
  const { error: delError } = await supabase.from("slot_rules").delete().eq("business_id", businessId);
  if (delError) return dbError(delError);
  if (rows.length) {
    const { error } = await supabase.from("slot_rules").insert(rows);
    if (error) {
      if (previous?.length) await supabase.from("slot_rules").insert(previous); // restore
      return dbError(error);
    }
  }
  refresh(businessId, ctx.business.slug);
  return { ok: true };
}

export async function addBlackoutAction(businessId: string, input: unknown): Promise<ActionResult> {
  const { ctx, denied } = await owner(businessId);
  if (denied) return denied;
  const parsed = blackoutSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("blackout_dates").upsert(
    { business_id: businessId, date: parsed.data.date, reason: parsed.data.reason || null },
    {
      onConflict: "business_id,date",
    },
  );
  if (error) return dbError(error);
  refresh(businessId, ctx.business.slug);
  return { ok: true };
}

export async function removeBlackoutAction(businessId: string, id: string): Promise<ActionResult> {
  const { ctx, denied } = await owner(businessId);
  if (denied) return denied;
  if (!UUID.test(id)) return fail("Invalid date.");
  const supabase = await createClient();
  const { error } = await supabase.from("blackout_dates").delete().eq("id", id).eq("business_id", businessId);
  if (error) return dbError(error);
  refresh(businessId, ctx.business.slug);
  return { ok: true };
}

export async function saveServiceAction(
  businessId: string,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const { ctx, denied } = await owner(businessId);
  if (denied) return denied;
  const parsed = serviceSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const s = parsed.data;
  const row = {
    name: s.name,
    description: s.description || null,
    duration_minutes: s.duration_minutes,
    buffer_minutes: s.buffer_minutes,
    price_cents: s.price,
    is_active: s.is_active,
  };
  const supabase = await createClient();
  if (s.id) {
    const { error } = await supabase
      .from("services")
      .update(row)
      .eq("id", s.id)
      .eq("business_id", businessId);
    if (error) return dbError(error);
    refresh(businessId, ctx.business.slug);
    return { ok: true, id: s.id };
  }
  const { count } = await supabase
    .from("services")
    .select("id", { count: "exact", head: true })
    .eq("business_id", businessId);
  const { data, error } = await supabase
    .from("services")
    .insert({ ...row, business_id: businessId, sort_order: count ?? 0 })
    .select("id")
    .single();
  if (error || !data) return dbError(error);
  refresh(businessId, ctx.business.slug);
  return { ok: true, id: data.id };
}

export async function archiveServiceAction(businessId: string, serviceId: string): Promise<ActionResult> {
  const { ctx, denied } = await owner(businessId);
  if (denied) return denied;
  if (!UUID.test(serviceId)) return fail("Invalid service.");
  const supabase = await createClient();
  const { error } = await supabase
    .from("services")
    .update({ archived_at: new Date().toISOString(), is_active: false })
    .eq("id", serviceId)
    .eq("business_id", businessId);
  if (error) return dbError(error);
  refresh(businessId, ctx.business.slug);
  return { ok: true };
}

/** Owners set anyone's working hours; staff only their own (RLS enforces this too). */
export async function saveWorkingHoursAction(
  businessId: string,
  userId: string,
  input: unknown,
): Promise<ActionResult> {
  const ctx = await getBusinessContext(businessId);
  if (!UUID.test(userId)) return fail("Invalid member.");
  if (ctx.role !== "owner" && ctx.user.id !== userId) return fail("You can only change your own hours.");
  const parsed = workingHoursSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const hours = parsed.data as OpeningHours;
  const rows = WEEKDAYS.flatMap((day) =>
    hours[day].map((r) => ({
      business_id: businessId,
      user_id: userId,
      weekday: weekdayToIso(day),
      start_time: r.open,
      end_time: r.close,
    })),
  );
  const supabase = await createClient();
  const { data: previous } = await supabase
    .from("staff_availability")
    .select("*")
    .eq("business_id", businessId)
    .eq("user_id", userId);
  const { error: delError } = await supabase
    .from("staff_availability")
    .delete()
    .eq("business_id", businessId)
    .eq("user_id", userId);
  if (delError) return dbError(delError);
  if (rows.length) {
    const { error } = await supabase.from("staff_availability").insert(rows);
    if (error) {
      if (previous?.length) await supabase.from("staff_availability").insert(previous);
      return dbError(error);
    }
  }
  refresh(businessId, ctx.business.slug);
  return { ok: true };
}
