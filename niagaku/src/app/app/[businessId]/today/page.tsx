import { getTranslations } from "next-intl/server";
import { TodayMessages, type DueMessage } from "@/components/today/today-messages";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BookingStatusBadge } from "@/components/bookings/status-badge";
import { getBusinessContext } from "@/lib/auth";
import type { BookingStatus } from "@/lib/bookings/types";
import { addDays, formatTimeOfDay, localDateString, localToInstant } from "@/lib/schedule/dates";
import { buildScheduledMessage, type TemplateKey } from "@/lib/schedule/scheduled-messages";
import { siteUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { buildWaLink } from "@/lib/whatsapp";

export default async function TodayPage({ params }: PageProps<"/app/[businessId]/today">) {
  const { businessId } = await params;
  const { business } = await getBusinessContext(businessId);
  const t = await getTranslations("today");
  const ts = await getTranslations("bookingStatus");
  const tz = business.timezone;
  const today = localDateString(new Date(), tz);
  const endOfDay = localToInstant(addDays(today, 1), "00:00", tz).toISOString();
  const supabase = await createClient();

  const [{ data: messages }, { data: bookings }, { data: preorders }] = await Promise.all([
    supabase
      .from("scheduled_messages")
      .select("id, template_key, payload, send_at, to_phone")
      .eq("business_id", businessId)
      .eq("status", "queued")
      .lt("send_at", endOfDay)
      .order("send_at")
      .limit(200),
    business.mode !== "orders"
      ? supabase
          .from("bookings")
          .select("id, booking_no, customer_name, service_name, start_at, status")
          .eq("business_id", businessId)
          .eq("booking_date", today)
          .in("status", ["pending", "confirmed", "completed", "no_show"])
          .order("start_at")
      : Promise.resolve({ data: [] }),
    business.mode !== "appointments"
      ? supabase
          .from("orders")
          .select("id, order_no, customer_name, scheduled_for, status, item_count")
          .eq("business_id", businessId)
          .eq("order_date", today)
          .not("scheduled_for", "is", null)
          .not("status", "in", "(cancelled)")
          .order("scheduled_for")
      : Promise.resolve({ data: [] }),
  ]);

  const now = new Date().getTime();
  const toDue = (m: NonNullable<typeof messages>[number]): DueMessage => {
    const text = buildScheduledMessage(
      m.template_key as TemplateKey,
      m.payload as Record<string, unknown>,
      siteUrl(),
    );
    return {
      id: m.id,
      label: t(`templates.${m.template_key}`),
      customer: String((m.payload as Record<string, unknown>).customer_name ?? ""),
      time: formatTimeOfDay(m.send_at, tz),
      text,
      waUrl: buildWaLink(m.to_phone, text),
    };
  };
  const due = (messages ?? []).filter((m) => new Date(m.send_at).getTime() <= now).map(toDue);
  const later = (messages ?? []).filter((m) => new Date(m.send_at).getTime() > now).map(toDue);

  type Preorder = {
    id: string;
    order_no: string;
    customer_name: string;
    scheduled_for: string | null;
    item_count: number;
  };
  const slots = new Map<string, { time: string; orders: Preorder[] }>();
  for (const o of (preorders ?? []) as Preorder[]) {
    const key = o.scheduled_for!;
    const entry = slots.get(key) ?? { time: formatTimeOfDay(key, tz), orders: [] };
    entry.orders.push(o);
    slots.set(key, entry);
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <div>
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </div>

      <TodayMessages businessId={businessId} due={due} later={later} />

      {business.mode !== "orders" ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("bookings", { count: bookings?.length ?? 0 })}</CardTitle>
          </CardHeader>
          <CardContent>
            {bookings?.length ? (
              <ul className="divide-y">
                {bookings.map((b) => (
                  <li key={b.id} className="flex items-center gap-3 py-2">
                    <span className="w-16 font-semibold tabular-nums">{formatTimeOfDay(b.start_at, tz)}</span>
                    <span className="min-w-0 flex-1 truncate">
                      {b.customer_name} · {b.service_name}
                    </span>
                    <BookingStatusBadge
                      status={b.status as BookingStatus}
                      label={ts(b.status as BookingStatus)}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{t("noBookings")}</p>
            )}
          </CardContent>
        </Card>
      ) : null}

      {business.mode !== "appointments" ? (
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>{t("preorders", { count: preorders?.length ?? 0 })}</CardTitle>
            <a href={`/app/${businessId}/prep?date=${today}`} className="text-sm font-medium text-primary">
              {t("prep")}
            </a>
          </CardHeader>
          <CardContent>
            {slots.size ? (
              <ul className="grid gap-3">
                {[...slots.values()].map((s) => (
                  <li key={s.time}>
                    <p className="font-semibold">{s.time}</p>
                    <p className="text-sm text-muted-foreground">
                      {s.orders.map((o) => `${o.order_no} ${o.customer_name} (${o.item_count})`).join(" · ")}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{t("noPreorders")}</p>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
