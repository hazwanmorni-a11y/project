"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { MessageCircle, Phone } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { changeBookingStatusAction, rescheduleBookingAction } from "@/lib/actions/bookings";
import { buildBookingStatusMessage } from "@/lib/bookings/messages";
import { BOOKING_STATUSES, type BookingStatus } from "@/lib/bookings/types";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import { formatPhoneForDisplay } from "@/lib/phone";
import { formatSlot, formatTimeOfDay, localDateString, minutesOfDay } from "@/lib/schedule/dates";
import { buildWaLink } from "@/lib/whatsapp/link";
import type { CalendarBooking } from "./bookings-calendar";
import { BookingStatusBadge } from "./status-badge";

export function BookingSheet({
  booking,
  onClose,
  businessId,
  businessName,
  currency,
  timezone,
  siteUrl,
  members,
  onStatus,
}: {
  booking: CalendarBooking;
  onClose: () => void;
  businessId: string;
  businessName: string;
  currency: CurrencyCode;
  timezone: string;
  siteUrl: string;
  members: { id: string; name: string }[];
  onStatus: (id: string, status: BookingStatus) => void;
}) {
  const t = useTranslations("calendar");
  const ts = useTranslations("bookingStatus");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);
  const startMin = minutesOfDay(booking.start_at, timezone);
  const [date, setDate] = useState(localDateString(new Date(booking.start_at), timezone));
  const [time, setTime] = useState(
    `${String(Math.floor(startMin / 60)).padStart(2, "0")}:${String(startMin % 60).padStart(2, "0")}`,
  );
  const [memberId, setMemberId] = useState(booking.member_id);
  const memberName = members.find((m) => m.id === booking.member_id)?.name ?? "";

  const notifyUrl = buildWaLink(
    booking.customer_phone,
    buildBookingStatusMessage({
      status: booking.status,
      booking_no: booking.booking_no,
      business_name: businessName,
      service_name: booking.service_name,
      member_name: memberName,
      customer_name: booking.customer_name,
      start_at: booking.start_at,
      timezone,
      manage_url: `${siteUrl}/a/${booking.token}`,
    }),
  );

  return (
    <Sheet
      open
      onClose={onClose}
      closeLabel={t("close")}
      title={`${booking.booking_no} · ${booking.customer_name}`}
      description={`${formatSlot(booking.start_at, timezone)} – ${formatTimeOfDay(booking.end_at, timezone)}`}
      footer={
        <a
          href={notifyUrl}
          target="_blank"
          rel="noreferrer"
          className={buttonVariants({
            variant: changed ? "whatsapp" : "outline",
            size: "lg",
            className: "w-full",
          })}
          data-testid="booking-notify"
        >
          <MessageCircle /> {t("notify", { status: ts(booking.status) })}
        </a>
      }
    >
      <div className="grid gap-5">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <BookingStatusBadge status={booking.status} label={ts(booking.status)} />
          <span>{t("with", { name: memberName })}</span>
          <a
            href={`tel:${booking.customer_phone}`}
            className="ml-auto inline-flex items-center gap-1 font-medium text-primary"
          >
            <Phone className="size-4" aria-hidden /> {formatPhoneForDisplay(booking.customer_phone)}
          </a>
        </div>
        <p>
          {booking.service_name} · {t("minutes", { n: booking.duration_minutes })} ·{" "}
          {formatMoney(booking.price_cents, currency)}
        </p>
        {booking.notes ? (
          <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-950">📝 {booking.notes}</p>
        ) : null}
        {error ? <Alert variant="destructive">{error}</Alert> : null}

        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">{t("changeStatus")}</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {BOOKING_STATUSES.map((s) => (
              <Button
                key={s}
                variant={booking.status === s ? "default" : "outline"}
                aria-pressed={booking.status === s}
                disabled={pending}
                onClick={() => {
                  if (s === booking.status) return;
                  if (s === "cancelled" && !window.confirm(t("cancelConfirm", { no: booking.booking_no })))
                    return;
                  const previous = booking.status;
                  setError(null);
                  onStatus(booking.id, s);
                  startTransition(async () => {
                    const r = await changeBookingStatusAction(businessId, booking.id, s);
                    if (!r.ok) {
                      onStatus(booking.id, previous);
                      setError(r.error);
                    } else setChanged(true);
                  });
                }}
              >
                {ts(s)}
              </Button>
            ))}
          </div>
          {changed ? <p className="text-sm text-primary">{t("notifyHint")}</p> : null}
        </fieldset>

        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">{t("reschedule")}</legend>
          <div className="grid grid-cols-2 gap-2">
            <label className="sr-only" htmlFor="rs-date">
              {t("date")}
            </label>
            <Input id="rs-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <label className="sr-only" htmlFor="rs-time">
              {t("time")}
            </label>
            <Input
              id="rs-time"
              type="time"
              step={300}
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </div>
          {members.length > 1 ? (
            <>
              <label className="sr-only" htmlFor="rs-member">
                {t("member")}
              </label>
              <Select id="rs-member" value={memberId} onChange={(e) => setMemberId(e.target.value)}>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </Select>
            </>
          ) : null}
          <Button
            variant="outline"
            disabled={pending || !date || !time}
            onClick={() =>
              startTransition(async () => {
                setError(null);
                const r = await rescheduleBookingAction(businessId, booking.id, {
                  date,
                  time,
                  member_id: memberId,
                });
                if (!r.ok) return setError(r.error);
                setChanged(true);
                router.refresh();
              })
            }
          >
            {t("move")}
          </Button>
        </fieldset>
        <a
          href={`/a/${booking.token}`}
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
