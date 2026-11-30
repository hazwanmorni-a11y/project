"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useStoredValue } from "@/hooks/use-stored-value";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Bike, Columns3, List, MessageCircle, Phone, ShoppingBag } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { changeOrderStatusAction } from "@/lib/actions/orders";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import { buildStatusMessage } from "@/lib/orders/messages";
import { orderTotals } from "@/lib/orders/totals";
import { ORDER_STATUSES, type Fulfilment, type OrderItem, type OrderStatus } from "@/lib/orders/types";
import { formatPhoneForDisplay } from "@/lib/phone";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/time";
import { formatSlot, formatTimeOfDay } from "@/lib/schedule/dates";
import { cn } from "@/lib/utils";
import { buildWaLink } from "@/lib/whatsapp/link";
import { StatusBadge } from "./status-badge";

export type BoardOrder = {
  id: string;
  order_no: string;
  seq: number;
  customer_name: string;
  customer_phone: string;
  items: OrderItem[];
  item_count: number;
  subtotal_cents: number;
  fulfilment: Fulfilment;
  address: string | null;
  notes: string | null;
  status: OrderStatus;
  token: string;
  order_date: string;
  created_at: string;
  scheduled_for: string | null;
};

type View = "list" | "kanban";
const VIEW_KEY = "niagaku:orders-view";

function timeOf(iso: string, tz: string) {
  return formatTimeOfDay(iso, tz);
}

export function OrdersBoard({
  businessId,
  businessName,
  currency,
  timezone,
  date,
  today,
  siteUrl,
  initialOrders,
}: {
  businessId: string;
  businessName: string;
  currency: CurrencyCode;
  timezone: string;
  date: string;
  today: string;
  siteUrl: string;
  initialOrders: BoardOrder[];
}) {
  const t = useTranslations("orders");
  const ts = useTranslations("orderStatus");
  const router = useRouter();
  const [orders, setOrders] = useState(initialOrders);
  const [seenInitial, setSeenInitial] = useState(initialOrders);
  if (seenInitial !== initialOrders) {
    setSeenInitial(initialOrders);
    setOrders(initialOrders);
  }
  const [storedView, setView] = useStoredValue<View>(VIEW_KEY, "list");
  const view: View = storedView === "kanban" ? "kanban" : "list";
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const dateRef = useRef(date);
  useEffect(() => {
    dateRef.current = date;
  }, [date]);

  // Realtime: new orders and status changes appear without a reload (RLS applies).
  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session) await supabase.realtime.setAuth(data.session.access_token);
      if (cancelled) return;
      channel = supabase
        .channel(`orders:${businessId}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "orders", filter: `business_id=eq.${businessId}` },
          (payload) => {
            const row = payload.new as BoardOrder;
            if (!row?.id || row.order_date !== dateRef.current) return;
            setOrders((prev) => {
              const exists = prev.some((o) => o.id === row.id);
              return exists ? prev.map((o) => (o.id === row.id ? row : o)) : [row, ...prev];
            });
            if (payload.eventType === "INSERT")
              setToast(t("newOrderToast", { orderNo: row.order_no, name: row.customer_name }));
          },
        )
        .subscribe((status) => setLive(status === "SUBSCRIBED"));
    })();
    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [businessId, t]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(id);
  }, [toast]);

  const sorted = useMemo(
    () => [...orders].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [orders],
  );
  const totals = orderTotals(orders);
  const selected = orders.find((o) => o.id === selectedId) ?? null;

  const chooseView = (next: View) => setView(next);

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1">
          <label htmlFor="order-date" className="text-sm font-medium">
            {t("date")}
          </label>
          <Input
            id="order-date"
            type="date"
            className="w-auto"
            value={date}
            max={today}
            onChange={(e) =>
              e.target.value && router.push(`/app/${businessId}/orders?date=${e.target.value}`)
            }
          />
        </div>
        {date !== today ? (
          <Button variant="outline" onClick={() => router.push(`/app/${businessId}/orders`)}>
            {t("today")}
          </Button>
        ) : null}
        <div className="ml-auto inline-flex rounded-lg bg-muted p-1" role="group" aria-label={t("viewLabel")}>
          {(["list", "kanban"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => chooseView(v)}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium",
                view === v ? "bg-background shadow-sm" : "text-muted-foreground",
              )}
            >
              {v === "list" ? (
                <List className="size-4" aria-hidden />
              ) : (
                <Columns3 className="size-4" aria-hidden />
              )}
              {t(v)}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3" data-testid="order-totals">
        <Stat label={date === today ? t("ordersToday") : t("orders")} value={String(totals.count)} />
        <Stat label={t("revenue")} value={formatMoney(totals.revenue_cents, currency)} />
        <Stat label={t("open")} value={String(totals.open)} />
      </div>

      <a
        href={`/app/${businessId}/prep?date=${date}`}
        className="text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        {t("prepLink")}
      </a>

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <span
          className={cn("size-2 rounded-full", live ? "bg-primary" : "bg-muted-foreground/40")}
          aria-hidden
        />
        {live ? t("live") : t("connecting")}
      </p>

      <div aria-live="polite" className="contents">
        {toast ? (
          <Alert variant="success" className="font-medium" data-testid="new-order-toast">
            🔔 {toast}
          </Alert>
        ) : null}
      </div>

      {sorted.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">{t("none")}</CardContent>
        </Card>
      ) : view === "list" ? (
        <ul className="grid gap-2" data-testid="orders-list">
          {sorted.map((o) => (
            <li key={o.id}>
              <OrderCard
                order={o}
                currency={currency}
                timezone={timezone}
                onOpen={() => setSelectedId(o.id)}
                statusLabel={ts(o.status)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <div
          className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 lg:mx-0 lg:px-0"
          data-testid="orders-kanban"
        >
          {ORDER_STATUSES.map((status) => {
            const column = sorted.filter((o) => o.status === status);
            return (
              <section
                key={status}
                aria-label={ts(status)}
                className="w-72 shrink-0 snap-start rounded-xl bg-muted/60 p-2"
              >
                <h2 className="flex items-center justify-between px-1 py-1 text-sm font-semibold">
                  {ts(status)} <span className="text-muted-foreground">{column.length}</span>
                </h2>
                <ul className="grid gap-2">
                  {column.map((o) => (
                    <li key={o.id}>
                      <OrderCard
                        order={o}
                        currency={currency}
                        timezone={timezone}
                        onOpen={() => setSelectedId(o.id)}
                        statusLabel={ts(o.status)}
                        compact
                      />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      <OrderSheet
        key={selected?.id ?? "none"}
        order={selected}
        onClose={() => setSelectedId(null)}
        businessId={businessId}
        businessName={businessName}
        currency={currency}
        timezone={timezone}
        siteUrl={siteUrl}
        onStatusChanged={(id, status) =>
          setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)))
        }
      />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="p-3">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-lg font-bold tabular-nums">{value}</p>
      </CardContent>
    </Card>
  );
}

function OrderCard({
  order,
  currency,
  timezone,
  onOpen,
  statusLabel,
  compact,
}: {
  order: BoardOrder;
  currency: CurrencyCode;
  timezone: string;
  onOpen: () => void;
  statusLabel: string;
  compact?: boolean;
}) {
  const summary = order.items.map((i) => `${i.quantity}× ${i.name}`).join(", ");
  return (
    <button
      type="button"
      onClick={onOpen}
      className="grid w-full gap-1 rounded-xl border bg-card p-3 text-left hover:bg-accent"
      data-testid="order-card"
      data-order-no={order.order_no}
    >
      <div className="flex items-center gap-2">
        <span className="font-semibold">{order.order_no}</span>
        {!compact ? <StatusBadge status={order.status} label={statusLabel} /> : null}
        {order.scheduled_for ? (
          <span
            className="ml-auto rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-900"
            data-testid="pickup-time"
          >
            🕒 {timeOf(order.scheduled_for, timezone)}
          </span>
        ) : (
          <span className="ml-auto text-xs text-muted-foreground">{timeOf(order.created_at, timezone)}</span>
        )}
      </div>
      <div className="flex items-center gap-2 text-sm">
        {order.fulfilment === "delivery" ? (
          <Bike className="size-4 text-muted-foreground" aria-hidden />
        ) : (
          <ShoppingBag className="size-4 text-muted-foreground" aria-hidden />
        )}
        <span className="truncate">{order.customer_name}</span>
        <span className="ml-auto font-medium tabular-nums">
          {formatMoney(order.subtotal_cents, currency)}
        </span>
      </div>
      <p className="line-clamp-2 text-sm text-muted-foreground">{summary}</p>
    </button>
  );
}

function OrderSheet({
  order,
  onClose,
  businessId,
  businessName,
  currency,
  timezone,
  siteUrl,
  onStatusChanged,
}: {
  order: BoardOrder | null;
  onClose: () => void;
  businessId: string;
  businessName: string;
  currency: CurrencyCode;
  timezone: string;
  siteUrl: string;
  onStatusChanged: (id: string, status: OrderStatus) => void;
}) {
  const t = useTranslations("orders");
  const ts = useTranslations("orderStatus");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [justChanged, setJustChanged] = useState(false);

  if (!order)
    return (
      <Sheet open={false} onClose={onClose} title="">
        {null}
      </Sheet>
    );

  const statusUrl = `${siteUrl}/o/${order.token}`;
  const notifyUrl = buildWaLink(
    order.customer_phone,
    buildStatusMessage({
      status: order.status,
      order_no: order.order_no,
      business_name: businessName,
      customer_name: order.customer_name,
      fulfilment: order.fulfilment,
      status_url: statusUrl,
    }),
  );

  return (
    <Sheet
      open
      onClose={onClose}
      closeLabel={t("close")}
      title={`${order.order_no} · ${order.customer_name}`}
      description={formatDateTime(new Date(order.created_at), timezone)}
      footer={
        <a
          href={notifyUrl}
          target="_blank"
          rel="noreferrer"
          className={buttonVariants({
            variant: justChanged ? "whatsapp" : "outline",
            size: "lg",
            className: "w-full",
          })}
          data-testid="notify-whatsapp"
        >
          <MessageCircle /> {t("notify", { status: ts(order.status) })}
        </a>
      }
    >
      <div className="grid gap-5">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <StatusBadge status={order.status} label={ts(order.status)} />
          <span className="text-muted-foreground">
            {order.fulfilment === "delivery" ? t("delivery") : t("pickup")}
            {order.scheduled_for ? ` · ${formatSlot(order.scheduled_for, timezone)}` : ""}
          </span>
          <a
            href={`tel:${order.customer_phone}`}
            className="ml-auto inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
          >
            <Phone className="size-4" aria-hidden /> {formatPhoneForDisplay(order.customer_phone)}
          </a>
        </div>
        {order.fulfilment === "delivery" && order.address ? (
          <p className="rounded-md bg-muted p-3 text-sm">{order.address}</p>
        ) : null}

        <ul className="grid gap-2">
          {order.items.map((item, i) => (
            <li key={i} className="flex justify-between gap-3">
              <div>
                <p className="font-medium">
                  {item.quantity} × {item.name}
                </p>
                {item.options.map((o, j) => (
                  <p key={j} className="text-sm text-muted-foreground">
                    {o.group}: {o.choice}
                  </p>
                ))}
              </div>
              <span className="tabular-nums">{formatMoney(item.line_total_cents, currency)}</span>
            </li>
          ))}
        </ul>
        <div className="flex justify-between border-t pt-3 text-lg font-semibold">
          <span>{t("total")}</span>
          <span>{formatMoney(order.subtotal_cents, currency)}</span>
        </div>
        {order.notes ? (
          <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-950">📝 {order.notes}</p>
        ) : null}

        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">{t("changeStatus")}</legend>
          {error ? <Alert variant="destructive">{error}</Alert> : null}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {ORDER_STATUSES.map((s) => (
              <Button
                key={s}
                variant={order.status === s ? "default" : "outline"}
                aria-pressed={order.status === s}
                disabled={pending}
                onClick={() => {
                  if (s === order.status) return;
                  if (s === "cancelled" && !window.confirm(t("cancelConfirm", { orderNo: order.order_no })))
                    return;
                  const previous = order.status;
                  setError(null);
                  onStatusChanged(order.id, s);
                  startTransition(async () => {
                    const result = await changeOrderStatusAction(businessId, order.id, s);
                    if (!result.ok) {
                      onStatusChanged(order.id, previous);
                      setError(result.error);
                    } else {
                      setJustChanged(true);
                    }
                  });
                }}
              >
                {ts(s)}
              </Button>
            ))}
          </div>
          {justChanged ? <p className="text-sm text-primary">{t("notifyHint")}</p> : null}
        </fieldset>
        <a
          href={statusUrl}
          target="_blank"
          rel="noreferrer"
          className="text-sm text-primary underline-offset-4 hover:underline"
        >
          {t("customerPage")}
        </a>
      </div>
    </Sheet>
  );
}
