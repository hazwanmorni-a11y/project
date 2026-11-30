import { getTranslations } from "next-intl/server";
import { OrdersBoard, type BoardOrder } from "@/components/orders/orders-board";
import { getBusinessContext } from "@/lib/auth";
import { siteUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { orderDateSchema } from "@/lib/validation/order";

function localDate(tz: string, at = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(at);
}

export default async function OrdersPage({ params, searchParams }: PageProps<"/app/[businessId]/orders">) {
  const { businessId } = await params;
  const query = await searchParams;
  const { business } = await getBusinessContext(businessId);
  const t = await getTranslations("orders");
  const today = localDate(business.timezone);
  const parsed = orderDateSchema.safeParse(query.date);
  const date = parsed.success ? parsed.data : today;

  const supabase = await createClient();
  const { data: orders } = await supabase
    .from("orders")
    .select(
      "id, order_no, seq, customer_name, customer_phone, items, item_count, subtotal_cents, fulfilment, address, notes, status, token, order_date, created_at, scheduled_for",
    )
    .eq("business_id", businessId)
    .eq("order_date", date)
    .order("created_at", { ascending: false })
    .limit(500);

  return (
    <div className="grid grid-cols-1 gap-4">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <OrdersBoard
        businessId={businessId}
        businessName={business.name}
        currency={business.currency}
        timezone={business.timezone}
        date={date}
        today={today}
        siteUrl={siteUrl()}
        initialOrders={(orders ?? []) as unknown as BoardOrder[]}
      />
    </div>
  );
}
