import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { CheckCircle2, Circle, MessageCircle, XCircle } from "lucide-react";
import { AutoRefresh } from "@/components/public/auto-refresh";
import { StatusBadge } from "@/components/orders/status-badge";
import { BusinessAvatar } from "@/components/shell/business-avatar";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import type { Fulfilment, OrderItem, OrderStatus } from "@/lib/orders/types";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";
import { formatSlot } from "@/lib/schedule/dates";
import { cn } from "@/lib/utils";
import { buildWaLink } from "@/lib/whatsapp";

export const metadata: Metadata = { title: "Order status", robots: { index: false, follow: false } };

type PublicOrder = {
  order_no: string;
  status: OrderStatus;
  items: OrderItem[];
  subtotal_cents: number;
  currency: CurrencyCode;
  customer_name: string;
  fulfilment: Fulfilment;
  address: string | null;
  notes: string | null;
  created_at: string;
  scheduled_for: string | null;
  business: {
    name: string;
    slug: string;
    whatsapp_number: string;
    timezone: string;
    logo_url: string | null;
  };
  events: { status: OrderStatus; at: string }[];
};

const STEPS: OrderStatus[] = ["new", "confirmed", "preparing", "ready", "completed"];

export default async function OrderStatusPage({ params }: PageProps<"/o/[token]">) {
  const { token } = await params;
  if (!/^[0-9a-f]{32}$/.test(token)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_order_by_token", { p_token: token });
  if (!data) notFound();
  const order = data as unknown as PublicOrder;
  const t = await getTranslations("orderPage");
  const ts = await getTranslations("orderStatus");
  const tz = order.business.timezone;
  const reached = new Map(order.events.map((e) => [e.status, e.at]));
  const currentIndex = STEPS.indexOf(order.status);

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-5 px-4 py-6">
      <AutoRefresh seconds={20} />
      <header className="flex items-center gap-3">
        <BusinessAvatar name={order.business.name} logoUrl={order.business.logo_url} size={48} />
        <div>
          <p className="font-semibold">{order.business.name}</p>
          <p className="text-sm text-muted-foreground">{formatDateTime(new Date(order.created_at), tz)}</p>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t("title", { orderNo: order.order_no })}</h1>
        <StatusBadge status={order.status} label={ts(order.status)} className="text-sm" />
      </div>

      {order.scheduled_for ? (
        <p
          className="rounded-lg bg-secondary px-4 py-3 font-medium text-secondary-foreground"
          data-testid="pickup-time"
        >
          🕒{" "}
          {t(order.fulfilment === "delivery" ? "deliveryAt" : "pickupAt", {
            time: formatSlot(order.scheduled_for, tz),
          })}
        </p>
      ) : null}

      <Card>
        <CardContent className="pt-5">
          {order.status === "cancelled" ? (
            <p className="flex items-center gap-2 font-medium text-destructive">
              <XCircle className="size-5" aria-hidden /> {t("cancelled")}
            </p>
          ) : (
            <ol className="grid gap-3" aria-label={t("progress")}>
              {STEPS.map((step, i) => {
                const done = i <= currentIndex;
                const at = reached.get(step);
                return (
                  <li
                    key={step}
                    className="flex items-center gap-3"
                    aria-current={i === currentIndex ? "step" : undefined}
                  >
                    {done ? (
                      <CheckCircle2 className="size-5 text-primary" aria-hidden />
                    ) : (
                      <Circle className="size-5 text-muted-foreground" aria-hidden />
                    )}
                    <span className={cn("flex-1", done ? "font-medium" : "text-muted-foreground")}>
                      {step === "ready" && order.fulfilment === "delivery" ? t("readyDelivery") : ts(step)}
                    </span>
                    {at ? (
                      <span className="text-xs text-muted-foreground">
                        {formatDateTime(new Date(at), tz).split(", ").pop()}
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("items")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <ul className="grid gap-2">
            {order.items.map((item, i) => (
              <li key={i} className="flex justify-between gap-3 text-sm">
                <div>
                  <p>
                    {item.quantity} × {item.name}
                  </p>
                  {item.options.map((o, j) => (
                    <p key={j} className="text-muted-foreground">
                      {o.group}: {o.choice}
                    </p>
                  ))}
                </div>
                <span className="tabular-nums">{formatMoney(item.line_total_cents, order.currency)}</span>
              </li>
            ))}
          </ul>
          <div className="flex justify-between border-t pt-3 font-semibold">
            <span>{t("total")}</span>
            <span>{formatMoney(order.subtotal_cents, order.currency)}</span>
          </div>
          <p className="text-sm text-muted-foreground">
            {order.fulfilment === "delivery" ? t("delivery", { address: order.address ?? "" }) : t("pickup")}
          </p>
          {order.notes ? (
            <p className="text-sm text-muted-foreground">{t("notes", { notes: order.notes })}</p>
          ) : null}
        </CardContent>
      </Card>

      <a
        href={buildWaLink(order.business.whatsapp_number, t("chatMessage", { orderNo: order.order_no }))}
        className={buttonVariants({ variant: "whatsapp", size: "lg" })}
      >
        <MessageCircle /> {t("chat")}
      </a>
      <p className="text-center text-xs text-muted-foreground">{t("autoRefresh")}</p>
    </main>
  );
}
