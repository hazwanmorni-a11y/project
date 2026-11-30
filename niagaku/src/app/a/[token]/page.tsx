import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { CalendarClock, MessageCircle } from "lucide-react";
import { ManageBooking } from "@/components/booking/manage-booking";
import { BusinessAvatar } from "@/components/shell/business-avatar";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { BookingStatus } from "@/lib/bookings/types";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import { formatSlot, localDateString } from "@/lib/schedule/dates";
import { createClient } from "@/lib/supabase/server";
import { buildWaLink } from "@/lib/whatsapp";

export const metadata: Metadata = { title: "Your booking", robots: { index: false, follow: false } };

type PublicBooking = {
  booking_no: string;
  status: BookingStatus;
  service_id: string | null;
  service_name: string;
  duration_minutes: number;
  price_cents: number;
  currency: CurrencyCode;
  start_at: string;
  member_name: string;
  notes: string | null;
  can_change: boolean;
  can_cancel: boolean;
  change_cutoff_minutes: number;
  business: {
    name: string;
    slug: string;
    whatsapp_number: string;
    timezone: string;
    logo_url: string | null;
  };
};

export default async function BookingPage({ params }: PageProps<"/a/[token]">) {
  const { token } = await params;
  if (!/^[0-9a-f]{32}$/.test(token)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_booking_by_token", { p_token: token });
  if (!data) notFound();
  const b = data as unknown as PublicBooking;
  const t = await getTranslations("manageBooking");
  const ts = await getTranslations("bookingStatus");
  const tz = b.business.timezone;

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-5 px-4 py-6">
      <header className="flex items-center gap-3">
        <BusinessAvatar name={b.business.name} logoUrl={b.business.logo_url} size={48} />
        <p className="font-semibold">{b.business.name}</p>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t("title", { bookingNo: b.booking_no })}</h1>
        <span
          className="rounded-full bg-secondary px-3 py-1 text-sm font-medium text-secondary-foreground"
          data-status={b.status}
        >
          {ts(b.status)}
        </span>
      </div>
      <Card>
        <CardContent className="grid gap-2 pt-5">
          <p className="flex items-center gap-2 text-lg font-semibold" data-testid="booking-when">
            <CalendarClock className="size-5 text-primary" aria-hidden /> {formatSlot(b.start_at, tz)}
          </p>
          <p>
            {b.service_name} · {t("minutes", { n: b.duration_minutes })} ·{" "}
            {formatMoney(b.price_cents, b.currency)}
          </p>
          <p className="text-muted-foreground">{t("with", { name: b.member_name })}</p>
          {b.notes ? <p className="text-sm text-muted-foreground">📝 {b.notes}</p> : null}
          <p className="text-xs text-muted-foreground">{t("timezone", { tz })}</p>
        </CardContent>
      </Card>

      {b.status === "pending" ? <p className="text-sm text-muted-foreground">{t("pendingHint")}</p> : null}

      <ManageBooking
        token={token}
        slug={b.business.slug}
        serviceId={b.service_id}
        timezone={tz}
        today={localDateString(new Date(), tz)}
        canChange={b.can_change}
        canCancel={b.can_cancel}
        cutoffMinutes={b.change_cutoff_minutes}
      />

      <a
        href={buildWaLink(b.business.whatsapp_number, t("chatMessage", { bookingNo: b.booking_no }))}
        className={buttonVariants({ variant: "outline", size: "lg" })}
      >
        <MessageCircle /> {t("chat")}
      </a>
    </main>
  );
}
