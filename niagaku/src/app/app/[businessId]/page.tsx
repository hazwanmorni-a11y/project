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
  const [{ data: profile }, { count: teamCount }, { data: todayOrders }, { count: productCount }] =
    await Promise.all([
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
    ]);
  const totals = orderTotals(todayOrders ?? []);

  const hours = parseOpeningHours(business.opening_hours);
  const checklist = [
    { key: "created", done: true, href: null },
    { key: "products", done: (productCount ?? 0) > 0, href: `/app/${businessId}/products/new` },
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

      <div className="grid gap-4 sm:grid-cols-3">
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
        <Link href={`/app/${businessId}/orders`} className="rounded-xl border p-4 hover:bg-accent">
          <p className="text-sm text-muted-foreground">{t("stats.open")}</p>
          <p className="text-3xl font-bold tabular-nums">{totals.open}</p>
        </Link>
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

      <div className="grid gap-4 sm:grid-cols-2">
        {(["bookings", "customers"] as const).map((key, i) => (
          <Card key={key}>
            <CardHeader>
              <CardDescription>{t(`stats.${key}`)}</CardDescription>
              <CardTitle className="text-3xl">—</CardTitle>
              <Badge variant="muted" className="w-fit">
                {t("comingIn", { phase: i + 2 })}
              </Badge>
            </CardHeader>
          </Card>
        ))}
      </div>
    </div>
  );
}
