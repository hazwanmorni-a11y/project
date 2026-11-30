"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { getBusinessContext } from "@/lib/auth";
import { buildBookingChangeMessage, buildBookingMessage } from "@/lib/bookings/messages";
import { BOOKING_STATUSES } from "@/lib/bookings/types";
import type { CurrencyCode } from "@/lib/money";
import { localToInstant } from "@/lib/schedule/dates";
import { siteUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { adminBookingSchema, bookingRequestSchema } from "@/lib/validation/schedule";
import { buildWaLink } from "@/lib/whatsapp";
import { dbError, fail, fromZodError, type ActionResult } from "./result";

const UUID = /^[0-9a-f-]{36}$/i;
const TOKEN = /^[0-9a-f]{32}$/;

type BookingJson = {
  id: string;
  booking_no: string;
  token: string;
  status: string;
  service_name: string;
  duration_minutes: number;
  price_cents: number;
  currency: CurrencyCode;
  start_at: string;
  customer_name: string;
  notes: string | null;
  member_name: string;
  business: { name: string; slug: string; whatsapp_number: string; timezone: string };
};

async function bookingError(message: string | undefined) {
  const t = await getTranslations("booking.errors");
  const [code, field] = (message ?? "").split(":");
  switch (code) {
    case "slot_taken":
      return fail(t("slotTaken"));
    case "rate_limited":
      return fail(t("rateLimited"));
    case "too_late":
      return fail(t("tooLate"));
    case "too_many_changes":
      return fail(t("tooManyChanges"));
    case "shop_not_found":
    case "not_found":
      return fail(t("notFound"));
    case "invalid":
      if (field === "customer_phone") return fail(t("phone"), { customer_phone: t("phone") });
      return fail(t("invalid"));
    default:
      console.error("booking failed", message);
      return fail(t("generic"));
  }
}

/** Public: book an appointment, then hand the confirmation to WhatsApp. */
export async function createBookingAction(
  slug: string,
  input: unknown,
): Promise<ActionResult<{ bookingNo: string; manageUrl: string; message: string; waUrl: string }>> {
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) return fail("Not found.");
  const parsed = bookingRequestSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_booking", { p_slug: slug, p_payload: parsed.data });
  if (error || !data) return bookingError(error?.message);
  const b = data as unknown as BookingJson;
  const manageUrl = `${siteUrl()}/a/${b.token}`;
  const message = buildBookingMessage({
    ...b,
    business_name: b.business.name,
    timezone: b.business.timezone,
    manage_url: manageUrl,
  });
  return {
    ok: true,
    bookingNo: b.booking_no,
    manageUrl,
    message,
    waUrl: buildWaLink(b.business.whatsapp_number, message),
  };
}

export async function rescheduleByTokenAction(
  token: string,
  startAt: string,
): Promise<ActionResult<{ waUrl: string }>> {
  if (!TOKEN.test(token) || !z.iso.datetime({ offset: true }).safeParse(startAt).success)
    return fail("Invalid request.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("reschedule_booking_by_token", {
    p_token: token,
    p_start: startAt,
  });
  if (error || !data) return bookingError(error?.message);
  const b = data as unknown as BookingJson;
  revalidatePath(`/a/${token}`);
  const message = buildBookingChangeMessage("rescheduled", {
    ...b,
    timezone: b.business.timezone,
    manage_url: `${siteUrl()}/a/${token}`,
  });
  return { ok: true, waUrl: buildWaLink(b.business.whatsapp_number, message) };
}

export async function cancelByTokenAction(token: string): Promise<ActionResult<{ waUrl: string }>> {
  if (!TOKEN.test(token)) return fail("Invalid request.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("cancel_booking_by_token", { p_token: token });
  if (error || !data) return bookingError(error?.message);
  const b = data as unknown as BookingJson;
  revalidatePath(`/a/${token}`);
  const message = buildBookingChangeMessage("cancelled", {
    ...b,
    timezone: b.business.timezone,
    manage_url: `${siteUrl()}/a/${token}`,
  });
  return { ok: true, waUrl: buildWaLink(b.business.whatsapp_number, message) };
}

export async function changeBookingStatusAction(
  businessId: string,
  bookingId: string,
  status: unknown,
): Promise<ActionResult> {
  await getBusinessContext(businessId);
  const parsed = z.enum(BOOKING_STATUSES).safeParse(status);
  if (!parsed.success || !UUID.test(bookingId)) return fail("Invalid status.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("change_booking_status", {
    p_booking_id: bookingId,
    p_status: parsed.data,
  });
  if (error) return error.message === "slot_taken" ? bookingError(error.message) : dbError(error);
  revalidatePath(`/app/${businessId}`, "layout");
  return { ok: true };
}

export async function rescheduleBookingAction(
  businessId: string,
  bookingId: string,
  input: { date: string; time: string; member_id?: string | null },
): Promise<ActionResult> {
  const { business } = await getBusinessContext(businessId);
  if (!UUID.test(bookingId) || !/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !/^\d{2}:\d{2}$/.test(input.time)) {
    return fail("Invalid time.");
  }
  if (input.member_id && !UUID.test(input.member_id)) return fail("Invalid member.");
  const start = localToInstant(input.date, input.time, business.timezone).toISOString();
  const supabase = await createClient();
  const { error } = await supabase.rpc("reschedule_booking", {
    p_booking_id: bookingId,
    p_start: start,
    p_member_id: input.member_id ?? undefined,
  });
  if (error) return error.message === "slot_taken" ? bookingError(error.message) : dbError(error);
  revalidatePath(`/app/${businessId}`, "layout");
  return { ok: true };
}

export async function createBookingAdminAction(businessId: string, input: unknown): Promise<ActionResult> {
  const { business } = await getBusinessContext(businessId);
  const parsed = adminBookingSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const { date, time, ...rest } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_booking_admin", {
    p_business_id: businessId,
    p_payload: { ...rest, start_at: localToInstant(date, time, business.timezone).toISOString() },
  });
  if (error) return bookingError(error.message);
  revalidatePath(`/app/${businessId}`, "layout");
  return { ok: true };
}

export async function markMessageSentAction(businessId: string, messageId: string): Promise<ActionResult> {
  await getBusinessContext(businessId);
  if (!UUID.test(messageId)) return fail("Invalid message.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_message_sent", { p_message_id: messageId });
  if (error) return dbError(error);
  revalidatePath(`/app/${businessId}`, "layout");
  return { ok: true };
}

export async function skipMessageAction(businessId: string, messageId: string): Promise<ActionResult> {
  await getBusinessContext(businessId);
  if (!UUID.test(messageId)) return fail("Invalid message.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("skip_message", { p_message_id: messageId });
  if (error) return dbError(error);
  revalidatePath(`/app/${businessId}`, "layout");
  return { ok: true };
}
