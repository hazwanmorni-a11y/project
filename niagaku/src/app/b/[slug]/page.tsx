import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { CalendarPlus, Clock, MapPin, MessageCircle } from "lucide-react";
import { HoursList } from "@/components/public/hours-list";
import { BusinessAvatar } from "@/components/shell/business-avatar";
import { Storefront } from "@/components/storefront/storefront";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { getPublicCatalog } from "@/lib/catalog/server";
import { nextOpening, todayKey } from "@/lib/hours";
import { formatHhmm } from "@/lib/time";
import { buildWaLink, greetingMessage } from "@/lib/whatsapp";

export async function generateMetadata({ params }: PageProps<"/b/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const catalog = await getPublicCatalog(slug);
  if (!catalog) return { title: "Not found" };
  const { business } = catalog;
  return {
    title: business.name,
    description: `Order from ${business.name} on WhatsApp.`,
    openGraph: { title: business.name, images: business.logo_url ? [business.logo_url] : [] },
  };
}

export default async function PublicBusinessPage({ params }: PageProps<"/b/[slug]">) {
  const { slug } = await params;
  const catalog = await getPublicCatalog(slug);
  if (!catalog) notFound();
  const { business } = catalog;

  const t = await getTranslations("publicPage");
  const tc = await getTranslations("categories");
  const th = await getTranslations("hours");
  const now = new Date();
  const next = business.is_open ? null : nextOpening(business.opening_hours, now, business.timezone);
  // "Opens tomorrow at 7:00am" when we know; null when open or no hours set.
  const opensAt = next
    ? t(next.inDays === 0 ? "opensToday" : next.inDays === 1 ? "opensTomorrow" : "opensOn", {
        day: th(`days.${next.day}`),
        time: formatHhmm(next.time),
      })
    : null;
  const closedMessage = business.is_open
    ? null
    : business.blackout_today
      ? t("closedToday")
      : (opensAt ?? t("noHours"));

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-5 px-4 py-6">
      <header className="flex items-center gap-4">
        <BusinessAvatar
          name={business.name}
          logoUrl={business.logo_url}
          size={64}
          className="rounded-2xl text-2xl"
        />
        <div className="min-w-0">
          <h1 className="text-2xl leading-tight font-bold">{business.name}</h1>
          <p className="text-muted-foreground">{tc(business.category)}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <Badge variant={business.is_open ? "default" : "muted"} data-testid="open-status">
              {business.is_open ? t("openNow") : t("closedNow")}
            </Badge>
            {closedMessage ? <span className="text-sm text-muted-foreground">{closedMessage}</span> : null}
          </div>
        </div>
      </header>

      <a
        href={buildWaLink(business.whatsapp_number, greetingMessage(business.name))}
        className={buttonVariants({ variant: "outline", className: "w-full" })}
        data-testid="whatsapp-button"
      >
        <MessageCircle /> {t("chat")}
      </a>

      {business.mode !== "orders" && business.has_services ? (
        <Link
          href={`/b/${business.slug}/book`}
          className={buttonVariants({ size: "lg", className: "w-full text-base" })}
          data-testid="book-button"
        >
          <CalendarPlus /> {t("book")}
        </Link>
      ) : null}

      {business.mode !== "appointments" ? (
        <>
          {!business.is_open && business.has_slots ? (
            <p className="rounded-lg bg-secondary px-3 py-2 text-sm text-secondary-foreground">
              {t("preordersOpen")}
            </p>
          ) : null}
          <Storefront catalog={catalog} opensAt={opensAt} />
        </>
      ) : null}

      <details className="rounded-xl border p-4">
        <summary className="flex cursor-pointer items-center gap-2 font-medium">
          <Clock aria-hidden className="size-4" /> {t("hours")}
        </summary>
        <div className="mt-3">
          <HoursList
            hours={business.opening_hours}
            today={todayKey(now, business.timezone)}
            tz={business.timezone}
          />
        </div>
      </details>
      {business.address ? (
        <p className="flex items-start gap-2 text-sm">
          <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <span>{business.address}</span>
        </p>
      ) : null}

      <footer className="pb-20 text-center text-xs text-muted-foreground">{t("poweredBy")}</footer>
    </main>
  );
}
