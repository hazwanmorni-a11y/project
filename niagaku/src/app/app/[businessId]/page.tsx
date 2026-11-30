import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { CheckCircle2, Circle } from "lucide-react";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { ShareLinkCard } from "@/components/business/share-link-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getBusinessContext } from "@/lib/auth";
import { parseOpeningHours } from "@/lib/hours";
import { formatMoney } from "@/lib/money";
import { orderTotals } from "@/lib/orders/totals";
import { siteUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { WEEKDAYS } from "@/lib/time";

export default async function DashboardPage({ params }: PageProps<"/app/[businessId]">) {
  const { businessId } = await params;
  const { business, role, user } = await getBusinessContext(businessId);
  const t = await getTranslations("dashboard");
  const supabase = await createClient();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: business.timezone }).format(new Date());
  const [
    { data: profile },
    { count: teamCount },
    { data: todayOrders },
    { count: productCount },
    { count: dueCount },
    { data: todayBookings },
    { count: serviceCount },
  ] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    supabase
      .from("business_members")
      .select("user_id", { count: "exact", head: true })
      .eq("business_id", businessId),
    supabase
      .from("orders")
      .select("status, subtotal_cents")
      .eq("business_id", businessId)
      .eq("order_date", today),
    supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("business_id", businessId)
      .is("archived_at", null),
    supabase
      .from("scheduled_messages")
      .select("id", { count: "exact", head: true })
      .eq("business_id", businessId)
      .eq("status", "queued")
      .lte("send_at", new Date().toISOString()),
    supabase
      .from("bookings")
      .select("status")
      .eq("business_id", businessId)
      .eq("booking_date", today)
      .in("status", ["pending", "confirmed"]),
    supabase
      .from("services")
      .select("id", { count: "exact", head: true })
      .eq("business_id", businessId)
      .is("archived_at", null),
  ]);
  const sellsProducts = business.mode !== "appointments";
  const takesBookings = business.mode !== "orders";
  const pendingBookings = (todayBookings ?? []).filter((b) => b.status === "pending").length;
  const totals = orderTotals(todayOrders ?? []);

  const hours = parseOpeningHours(business.opening_hours);
  const checklist = [
    { key: "created", done: true, href: null },
    ...(sellsProducts
      ? [{ key: "products", done: (productCount ?? 0) > 0, href: `/app/${businessId}/products/new` }]
      : []),
    ...(takesBookings
      ? [{ key: "services", done: (serviceCount ?? 0) > 0, href: `/app/${businessId}/services` }]
      : []),
    { key: "logo", done: Boolean(business.logo_url), href: `/app/${businessId}/settings/business` },
    {
      key: "hours",
      done: WEEKDAYS.some((d) => hours[d].length > 0),
      href: `/app/${businessId}/settings/business`,
    },
    { key: "team", done: (teamCount ?? 1) > 1, href: `/app/${businessId}/settings/team` },
  ];

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">
            {profile?.full_name ? t("greetingName", { name: profile.full_name }) : t("greeting")}
          </h1>
          <p className="text-muted-foreground">{t("subtitle")}</p>
        </div>
        <InstallPrompt />
      </div>

      {(dueCount ?? 0) > 0 ? (
        <Link
          href={`/app/${businessId}/today`}
          className="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950 hover:bg-amber-100"
          data-testid="due-banner"
        >
          <span className="text-2xl" aria-hidden>
            🔔
          </span>
          <span className="flex-1 font-medium">{t("dueMessages", { count: dueCount ?? 0 })}</span>
          <span className="text-sm font-semibold">{t("open")} →</span>
        </Link>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        {sellsProducts ? (
          <>
            <Link
              href={`/app/${businessId}/orders`}
              className="rounded-xl border p-4 hover:bg-accent"
              data-testid="stat-orders"
            >
              <p className="text-sm text-muted-foreground">{t("stats.orders")}</p>
              <p className="text-3xl font-bold tabular-nums">{totals.count}</p>
            </Link>
            <Link href={`/app/${businessId}/orders`} className="rounded-xl border p-4 hover:bg-accent">
              <p className="text-sm text-muted-foreground">{t("stats.revenue")}</p>
              <p className="text-3xl font-bold tabular-nums">
                {formatMoney(totals.revenue_cents, business.currency)}
              </p>
            </Link>
          </>
        ) : null}
        {takesBookings ? (
          <Link href={`/app/${businessId}/bookings`} className="rounded-xl border p-4 hover:bg-accent">
            <p className="text-sm text-muted-foreground">{t("stats.bookingsToday")}</p>
            <p className="text-3xl font-bold tabular-nums">{todayBookings?.length ?? 0}</p>
            {pendingBookings ? (
              <p className="text-sm text-amber-700">{t("stats.pending", { count: pendingBookings })}</p>
            ) : null}
          </Link>
        ) : (
          <Link href={`/app/${businessId}/orders`} className="rounded-xl border p-4 hover:bg-accent">
            <p className="text-sm text-muted-foreground">{t("stats.open")}</p>
            <p className="text-3xl font-bold tabular-nums">{totals.open}</p>
          </Link>
        )}
      </div>

      <ShareLinkCard
        url={`${siteUrl()}/b/${business.slug}`}
        businessName={business.name}
        qrHref={`/app/${businessId}/share`}
      />

      {role === "owner" ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("checklist.title")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2">
              {checklist.map((item) => (
                <li key={item.key} className="flex items-center gap-3">
                  {item.done ? (
                    <CheckCircle2 aria-hidden className="size-5 text-primary" />
                  ) : (
                    <Circle aria-hidden className="size-5 text-muted-foreground" />
                  )}
                  <span className={item.done ? "text-muted-foreground line-through" : ""}>
                    {item.href && !item.done ? (
                      <Link
                        href={item.href}
                        className="font-medium text-primary underline-offset-4 hover:underline"
                      >
                        {t(`checklist.${item.key}`)}
                      </Link>
                    ) : (
                      t(`checklist.${item.key}`)
                    )}
                  </span>
                  <span className="sr-only">{item.done ? t("checklist.done") : t("checklist.todo")}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardDescription>{t("stats.customers")}</CardDescription>
          <CardTitle className="text-3xl">—</CardTitle>
          <Badge variant="muted" className="w-fit">
            {t("comingIn", { phase: 3 })}
          </Badge>
        </CardHeader>
      </Card>
    </div>
  );
}
