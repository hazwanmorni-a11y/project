import { getTranslations } from "next-intl/server";
import { BookingsCalendar, type CalendarBooking } from "@/components/bookings/bookings-calendar";
import { getBusinessContext } from "@/lib/auth";
import { addDays, localDateString, startOfWeek } from "@/lib/schedule/dates";
import { siteUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { orderDateSchema } from "@/lib/validation/order";

export default async function BookingsPage({
  params,
  searchParams,
}: PageProps<"/app/[businessId]/bookings">) {
  const { businessId } = await params;
  const query = await searchParams;
  const { business } = await getBusinessContext(businessId);
  const t = await getTranslations("calendar");
  const today = localDateString(new Date(), business.timezone);
  const parsed = orderDateSchema.safeParse(query.date);
  const date = parsed.success ? parsed.data : today;
  const view = query.view === "week" ? "week" : "day";
  const from = view === "week" ? startOfWeek(date) : date;
  const to = view === "week" ? addDays(from, 6) : date;

  const supabase = await createClient();
  const [{ data: bookings }, { data: team }, { data: services }, { data: availability }] = await Promise.all([
    supabase
      .from("bookings")
      .select(
        "id, booking_no, service_name, duration_minutes, price_cents, member_id, customer_name, customer_phone, notes, start_at, end_at, status, token, booking_date, source",
      )
      .eq("business_id", businessId)
      .gte("booking_date", from)
      .lte("booking_date", to)
      .order("start_at")
      .limit(1000),
    supabase.rpc("list_team", { p_business_id: businessId }),
    supabase
      .from("services")
      .select("id, name, duration_minutes")
      .eq("business_id", businessId)
      .is("archived_at", null)
      .order("sort_order"),
    supabase.from("staff_availability").select("user_id, start_time, end_time").eq("business_id", businessId),
  ]);

  const bookable = new Set((availability ?? []).map((a) => a.user_id));
  for (const b of bookings ?? []) bookable.add(b.member_id);
  const members = (team ?? [])
    .filter((m) => bookable.has(m.user_id))
    .map((m) => ({ id: m.user_id, name: (m.full_name || m.email).split(" ")[0] }));
  const hours = (availability ?? []).flatMap((a) => [a.start_time, a.end_time]).sort();

  return (
    <div className="grid grid-cols-1 gap-4">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <BookingsCalendar
        businessId={businessId}
        businessName={business.name}
        currency={business.currency}
        timezone={business.timezone}
        siteUrl={siteUrl()}
        date={date}
        today={today}
        view={view}
        from={from}
        members={members}
        services={services ?? []}
        dayStart={hours[0]?.slice(0, 5) ?? "08:00"}
        dayEnd={hours[hours.length - 1]?.slice(0, 5) ?? "20:00"}
        initialBookings={(bookings ?? []) as CalendarBooking[]}
      />
    </div>
  );
}
