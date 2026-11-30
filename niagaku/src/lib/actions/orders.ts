"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { getBusinessContext } from "@/lib/auth";
import { buildOrderMessage } from "@/lib/orders/messages";
import type { Fulfilment, OrderItem } from "@/lib/orders/types";
import type { CurrencyCode } from "@/lib/money";
import { siteUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { checkoutSchema, orderItemsSchema, orderStatusSchema } from "@/lib/validation/order";
import { buildWaLink } from "@/lib/whatsapp";
import { dbError, fail, fromZodError, type ActionResult } from "./result";

type PlacedOrder = {
  token: string;
  order_no: string;
  items: OrderItem[];
  subtotal_cents: number;
  currency: CurrencyCode;
  customer_name: string;
  fulfilment: Fulfilment;
  address: string | null;
  notes: string | null;
  scheduled_for: string | null;
  business: { name: string; whatsapp_number: string; timezone: string };
};

/** Map place_order() error codes to friendly, translated messages. */
async function checkoutError(message: string | undefined) {
  const t = await getTranslations("checkout.errors");
  const [code, name, remaining] = (message ?? "").split(":");
  switch (code) {
    case "shop_closed":
      return fail(t("closed"));
    case "shop_not_found":
      return fail(t("notFound"));
    case "sold_out":
      return fail(t("soldOut", { name: name ?? "" }));
    case "limit_exceeded":
      return fail(t("limit", { name: name ?? "", remaining: Number(remaining ?? 0) }));
    case "rate_limited":
      return fail(t("rateLimited"));
    case "busy":
      return fail(t("busy"));
    case "slot_full":
      return fail(t("slotFull"), { scheduled_for: t("slotFull") });
    case "slot_unavailable":
      return fail(t("slotUnavailable"), { scheduled_for: t("slotUnavailable") });
    case "asap_disabled":
      return fail(t("asapDisabled"), { scheduled_for: t("asapDisabled") });
    case "ordering_disabled":
      return fail(t("notFound"));
    case "invalid":
      if (name === "customer_phone") return fail(t("phone"), { customer_phone: t("phone") });
      if (name === "address") return fail(t("address"), { address: t("address") });
      return fail(t("cartChanged"));
    default:
      console.error("place_order failed", message);
      return fail(t("generic"));
  }
}

/** Public checkout: validate, save the order (server prices it), return the WhatsApp message. */
export async function placeOrderAction(
  slug: string,
  input: unknown,
  items: unknown,
): Promise<
  ActionResult<{ token: string; orderNo: string; statusUrl: string; message: string; waUrl: string }>
> {
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) return fail("Shop not found.");
  const details = checkoutSchema.safeParse(input);
  if (!details.success) return fromZodError(details.error);
  const lines = orderItemsSchema.safeParse(items);
  if (!lines.success) return checkoutError("invalid:items");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("place_order", {
    p_slug: slug,
    p_payload: { ...details.data, items: lines.data },
  });
  if (error || !data) return checkoutError(error?.message);

  const order = data as unknown as PlacedOrder;
  const statusUrl = `${siteUrl()}/o/${order.token}`;
  const message = buildOrderMessage({
    order_no: order.order_no,
    business_name: order.business.name,
    items: order.items,
    subtotal_cents: order.subtotal_cents,
    currency: order.currency,
    fulfilment: order.fulfilment,
    address: order.address,
    customer_name: order.customer_name,
    notes: order.notes,
    status_url: statusUrl,
    scheduled_for: order.scheduled_for,
    timezone: order.business.timezone,
  });
  return {
    ok: true,
    token: order.token,
    orderNo: order.order_no,
    statusUrl,
    message,
    waUrl: buildWaLink(order.business.whatsapp_number, message),
  };
}

export async function changeOrderStatusAction(
  businessId: string,
  orderId: string,
  status: unknown,
): Promise<ActionResult> {
  await getBusinessContext(businessId);
  const parsed = orderStatusSchema.safeParse(status);
  if (!parsed.success || !/^[0-9a-f-]{36}$/i.test(orderId)) return fail("Invalid status.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("change_order_status", { p_order_id: orderId, p_status: parsed.data });
  if (error) return dbError(error);
  revalidatePath(`/app/${businessId}/orders`);
  return { ok: true };
}
