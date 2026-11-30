import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { BookingFlow } from "@/components/booking/booking-flow";
import { BusinessAvatar } from "@/components/shell/business-avatar";
import type { PublicService, PublicStaff } from "@/lib/bookings/types";
import type { CurrencyCode } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

type Options = {
  business: {
    id: string;
    name: string;
    slug: string;
    currency: CurrencyCode;
    timezone: string;
    logo_url: string | null;
    whatsapp_number: string;
    horizon_days: number;
    today: string;
  };
  services: PublicService[];
  staff: PublicStaff[];
};

async function getOptions(slug: string): Promise<Options | null> {
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_booking_options", { p_slug: slug });
  return (data as unknown as Options) ?? null;
}

export async function generateMetadata({ params }: PageProps<"/b/[slug]/book">): Promise<Metadata> {
  const { slug } = await params;
  const options = await getOptions(slug);
  return { title: options ? `Book · ${options.business.name}` : "Not found" };
}

export default async function BookPage({ params }: PageProps<"/b/[slug]/book">) {
  const { slug } = await params;
  const options = await getOptions(slug);
  if (!options) notFound();
  const t = await getTranslations("booking");
  const { business } = options;

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-5 px-4 py-6">
      <Link href={`/b/${business.slug}`} className="inline-flex items-center gap-1 text-sm text-primary">
        <ArrowLeft className="size-4" aria-hidden /> {business.name}
      </Link>
      <header className="flex items-center gap-3">
        <BusinessAvatar name={business.name} logoUrl={business.logo_url} size={48} />
        <h1 className="text-2xl font-bold">{t("title")}</h1>
      </header>
      {options.services.length === 0 || options.staff.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-muted-foreground">{t("unavailable")}</p>
      ) : (
        <BookingFlow
          slug={business.slug}
          currency={business.currency}
          timezone={business.timezone}
          today={business.today}
          horizonDays={business.horizon_days}
          services={options.services}
          staff={options.staff}
        />
      )}
    </main>
  );
}
