import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Clock, MapPin, MessageCircle } from "lucide-react";
import { BusinessAvatar } from "@/components/shell/business-avatar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { isOpenAt, parseOpeningHours, todayKey } from "@/lib/hours";
import { formatPhoneForDisplay } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { formatHhmm, WEEKDAYS } from "@/lib/time";
import { buildWaLink, greetingMessage } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";

const getPublicBusiness = cache(async (slug: string) => {
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("public_businesses").select("*").eq("slug", slug).maybeSingle();
  return data;
});

export async function generateMetadata({ params }: PageProps<"/b/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const business = await getPublicBusiness(slug);
  if (!business) return { title: "Not found" };
  return {
    title: business.name ?? undefined,
    description: `Chat with ${business.name} on WhatsApp.`,
    openGraph: { title: business.name ?? undefined, images: business.logo_url ? [business.logo_url] : [] },
  };
}

export default async function PublicBusinessPage({ params }: PageProps<"/b/[slug]">) {
  const { slug } = await params;
  const business = await getPublicBusiness(slug);
  if (!business || !business.name || !business.whatsapp_number) notFound();

  const t = await getTranslations("publicPage");
  const tc = await getTranslations("categories");
  const th = await getTranslations("hours");
  const tz = business.timezone ?? "Asia/Brunei";
  const hours = parseOpeningHours(business.opening_hours);
  const now = new Date();
  const open = isOpenAt(hours, now, tz);
  const today = todayKey(now, tz);
  const waLink = buildWaLink(business.whatsapp_number, greetingMessage(business.name));

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-5 px-4 py-8">
      <header className="flex items-center gap-4">
        <BusinessAvatar
          name={business.name}
          logoUrl={business.logo_url}
          size={72}
          className="rounded-2xl text-2xl"
        />
        <div className="min-w-0">
          <h1 className="text-2xl leading-tight font-bold">{business.name}</h1>
          {business.category ? <p className="text-muted-foreground">{tc(business.category)}</p> : null}
          <Badge variant={open ? "default" : "muted"} className="mt-2" data-testid="open-status">
            {open ? t("openNow") : t("closedNow")}
          </Badge>
        </div>
      </header>

      <a
        href={waLink}
        className={buttonVariants({ variant: "whatsapp", size: "lg", className: "w-full text-base" })}
        data-testid="whatsapp-button"
      >
        <MessageCircle /> {t("chat")}
      </a>
      <p className="-mt-2 text-center text-sm text-muted-foreground">
        {formatPhoneForDisplay(business.whatsapp_number)}
      </p>

      {business.address ? (
        <p className="flex items-start gap-2">
          <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <span>{business.address}</span>
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock aria-hidden className="size-4" /> {t("hours")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-1.5">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className={cn("flex justify-between gap-4 text-sm", day === today && "font-semibold")}
              >
                <dt>
                  {th(`days.${day}`)}
                  {day === today ? <span className="sr-only"> ({t("today")})</span> : null}
                </dt>
                <dd className="text-right">
                  {hours[day].length === 0
                    ? th("closed")
                    : hours[day].map((r) => `${formatHhmm(r.open)} – ${formatHhmm(r.close)}`).join(", ")}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-muted-foreground">{t("timezone", { tz })}</p>
        </CardContent>
      </Card>

      <footer className="mt-auto pt-6 text-center text-xs text-muted-foreground">{t("poweredBy")}</footer>
    </main>
  );
}
