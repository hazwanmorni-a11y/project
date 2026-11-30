"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { rescheduleBookingAction } from "@/lib/actions/bookings";
import type { BookingStatus } from "@/lib/bookings/types";
import type { CurrencyCode } from "@/lib/money";
import { addDays, dateRange, dayLabel, formatTimeOfDay, minutesOfDay } from "@/lib/schedule/dates";
import { createClient } from "@/lib/supabase/client";
import { hhmmToMinutes } from "@/lib/time";
import { cn } from "@/lib/utils";
import { BookingSheet } from "./booking-sheet";
import { NewBookingSheet } from "./new-booking-sheet";
import { BOOKING_STYLES, BookingStatusBadge } from "./status-badge";

export type CalendarBooking = {
  id: string;
  booking_no: string;
  service_name: string;
  duration_minutes: number;
  price_cents: number;
  member_id: string;
  customer_name: string;
  customer_phone: string;
  notes: string | null;
  start_at: string;
  end_at: string;
  status: BookingStatus;
  token: string;
  booking_date: string;
  source: string;
};

const SLOT = 15; // minutes per grid row
const ROW_PX = 20;

export function BookingsCalendar({
  businessId,
  businessName,
  currency,
  timezone,
  siteUrl,
  date,
  today,
  view,
  from,
  members,
  services,
  dayStart,
  dayEnd,
  initialBookings,
}: {
  businessId: string;
  businessName: string;
  currency: CurrencyCode;
  timezone: string;
  siteUrl: string;
  date: string;
  today: string;
  view: "day" | "week";
  from: string;
  members: { id: string; name: string }[];
  services: { id: string; name: string; duration_minutes: number }[];
  dayStart: string;
  dayEnd: string;
  initialBookings: CalendarBooking[];
}) {
  const t = useTranslations("calendar");
  const ts = useTranslations("bookingStatus");
  const router = useRouter();
  const [bookings, setBookings] = useState(initialBookings);
  const [seen, setSeen] = useState(initialBookings);
  if (seen !== initialBookings) {
    setSeen(initialBookings);
    setBookings(initialBookings);
  }
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [hideCancelled, setHideCancelled] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const selected = bookings.find((b) => b.id === selectedId) ?? null;
  const visible = bookings.filter((b) => !hideCancelled || b.status !== "cancelled");
  const memberName = (id: string) => members.find((m) => m.id === id)?.name ?? "—";

  // Live: any booking change for this business refreshes the server data.
  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session) await supabase.realtime.setAuth(data.session.access_token);
      if (cancelled) return;
      channel = supabase
        .channel(`bookings:${businessId}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "bookings", filter: `business_id=eq.${businessId}` },
          () => router.refresh(),
        )
        .subscribe();
    })();
    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [businessId, router]);

  const go = (d: string, v = view) => router.push(`/app/${businessId}/bookings?date=${d}&view=${v}`);
  const step = view === "week" ? 7 : 1;

  function move(bookingId: string, memberId: string, minutes: number) {
    const b = bookings.find((x) => x.id === bookingId);
    if (!b) return;
    const time = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
    setError(null);
    startTransition(async () => {
      const r = await rescheduleBookingAction(businessId, bookingId, { date, time, member_id: memberId });
      if (!r.ok) setError(r.error);
      router.refresh();
    });
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          aria-label={t("previous")}
          onClick={() => go(addDays(date, -step))}
        >
          <ChevronLeft />
        </Button>
        <Button variant="outline" size="icon" aria-label={t("next")} onClick={() => go(addDays(date, step))}>
          <ChevronRight />
        </Button>
        <p className="min-w-0 font-semibold" aria-live="polite" data-testid="calendar-range">
          {view === "week"
            ? `${dayLabel(from, "")} – ${dayLabel(addDays(from, 6), "")}`
            : dayLabel(date, today, { today: t("today"), tomorrow: t("tomorrow") })}
        </p>
        {date !== today ? (
          <Button variant="ghost" size="sm" onClick={() => go(today)}>
            {t("today")}
          </Button>
        ) : null}
        <div className="ml-auto inline-flex rounded-lg bg-muted p-1" role="group" aria-label={t("view")}>
          {(["day", "week"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => go(date, v)}
              className={cn(
                "h-9 rounded-md px-3 text-sm font-medium",
                view === v ? "bg-background shadow-sm" : "text-muted-foreground",
              )}
            >
              {t(v)}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => setCreating(true)} disabled={!services.length || !members.length}>
          <Plus /> {t("add")}
        </Button>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-[var(--primary)]"
            checked={hideCancelled}
            onChange={(e) => setHideCancelled(e.target.checked)}
          />
          {t("hideCancelled")}
        </label>
      </div>
      {error ? <Alert variant="destructive">{error}</Alert> : null}
      {!members.length ? <Alert>{t("noStaff")}</Alert> : null}

      {view === "week" ? (
        <div className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-7 lg:px-0">
          {dateRange(from, 7).map((d) => {
            const day = visible.filter((b) => b.booking_date === d);
            return (
              <section
                key={d}
                className="w-44 shrink-0 snap-start rounded-xl bg-muted/60 p-2 lg:w-auto"
                aria-label={dayLabel(d, "")}
              >
                <button
                  type="button"
                  onClick={() => go(d, "day")}
                  className={cn(
                    "mb-2 w-full rounded-md px-1 py-1 text-left text-sm font-semibold hover:bg-accent",
                    d === today && "text-primary",
                  )}
                >
                  {dayLabel(d, today, { today: t("today"), tomorrow: t("tomorrow") })}
                  <span className="ml-1 text-muted-foreground">{day.length}</span>
                </button>
                <ul className="grid gap-1.5">
                  {day.map((b) => (
                    <li key={b.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(b.id)}
                        className={cn(
                          "w-full rounded-md border px-2 py-1 text-left text-xs",
                          BOOKING_STYLES[b.status],
                        )}
                      >
                        <span className="font-semibold">{formatTimeOfDay(b.start_at, timezone)}</span>{" "}
                        {b.customer_name}
                        <span className="block truncate opacity-80">
                          {b.service_name} · {memberName(b.member_id)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <>
          {/* Phones: a simple time-ordered list. */}
          <div className="lg:hidden" data-testid="day-list">
            {visible.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-center text-muted-foreground">{t("none")}</CardContent>
              </Card>
            ) : (
              <ul className="grid gap-2">
                {visible.map((b) => (
                  <li key={b.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(b.id)}
                      className="grid w-full gap-1 rounded-xl border bg-card p-3 text-left hover:bg-accent"
                      data-testid="booking-card"
                      data-booking-no={b.booking_no}
                    >
                      <span className="flex items-center gap-2">
                        <span className="font-semibold">
                          {formatTimeOfDay(b.start_at, timezone)}–{formatTimeOfDay(b.end_at, timezone)}
                        </span>
                        <BookingStatusBadge status={b.status} label={ts(b.status)} />
                        <span className="ml-auto text-xs text-muted-foreground">
                          {memberName(b.member_id)}
                        </span>
                      </span>
                      <span className="text-sm">
                        {b.customer_name} · {b.service_name}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {/* Desktop: one column per staff member; drag a booking to move it. */}
          <div className="hidden lg:block">
            <DayGrid
              bookings={visible}
              members={members}
              timezone={timezone}
              dayStart={dayStart}
              dayEnd={dayEnd}
              onOpen={setSelectedId}
              onMove={move}
              statusLabel={(s) => ts(s)}
              dragHint={t("dragHint")}
            />
          </div>
        </>
      )}

      {selected ? (
        <BookingSheet
          key={selected.id}
          booking={selected}
          onClose={() => setSelectedId(null)}
          businessId={businessId}
          businessName={businessName}
          currency={currency}
          timezone={timezone}
          siteUrl={siteUrl}
          members={members}
          onStatus={(id, status) =>
            setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status } : b)))
          }
        />
      ) : null}
      <NewBookingSheet
        open={creating}
        onClose={() => setCreating(false)}
        businessId={businessId}
        date={date}
        services={services}
        members={members}
      />
    </div>
  );
}

function DayGrid({
  bookings,
  members,
  timezone,
  dayStart,
  dayEnd,
  onOpen,
  onMove,
  statusLabel,
  dragHint,
}: {
  bookings: CalendarBooking[];
  members: { id: string; name: string }[];
  timezone: string;
  dayStart: string;
  dayEnd: string;
  onOpen: (id: string) => void;
  onMove: (bookingId: string, memberId: string, minutes: number) => void;
  statusLabel: (s: BookingStatus) => string;
  dragHint: string;
}) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const startMin = useMemo(() => {
    const fromBookings = bookings.map((b) => minutesOfDay(b.start_at, timezone));
    return Math.floor(Math.min(hhmmToMinutes(dayStart), ...fromBookings) / 60) * 60;
  }, [bookings, dayStart, timezone]);
  const endMin = useMemo(() => {
    const fromBookings = bookings.map((b) => minutesOfDay(b.end_at, timezone));
    return Math.min(24 * 60, Math.ceil(Math.max(hhmmToMinutes(dayEnd), ...fromBookings) / 60) * 60);
  }, [bookings, dayEnd, timezone]);
  const rows = Math.max(1, (endMin - startMin) / SLOT);

  function onDragEnd(e: DragEndEvent) {
    if (!e.over) return;
    const [memberId, minutes] = String(e.over.id).split("|");
    onMove(String(e.active.id), memberId, Number(minutes));
  }

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <p className="mb-2 text-xs text-muted-foreground">{dragHint}</p>
      <div className="flex overflow-x-auto rounded-xl border">
        <div className="w-14 shrink-0 border-r bg-muted/40" aria-hidden>
          <div className="h-9 border-b" />
          {Array.from({ length: rows }, (_, i) => {
            const m = startMin + i * SLOT;
            return (
              <div key={i} className="relative text-[11px] text-muted-foreground" style={{ height: ROW_PX }}>
                {m % 60 === 0 ? <span className="absolute -top-2 right-1">{`${m / 60}:00`}</span> : null}
              </div>
            );
          })}
        </div>
        {members.map((member) => (
          <div key={member.id} className="min-w-44 flex-1 border-r last:border-r-0">
            <div className="flex h-9 items-center justify-center border-b bg-muted/40 text-sm font-semibold">
              {member.name}
            </div>
            <div className="relative">
              {Array.from({ length: rows }, (_, i) => (
                <Cell
                  key={i}
                  id={`${member.id}|${startMin + i * SLOT}`}
                  hour={(startMin + i * SLOT) % 60 === 0}
                />
              ))}
              {bookings
                .filter((b) => b.member_id === member.id)
                .map((b) => (
                  <Block
                    key={b.id}
                    booking={b}
                    top={((minutesOfDay(b.start_at, timezone) - startMin) / SLOT) * ROW_PX}
                    height={Math.max(ROW_PX, (b.duration_minutes / SLOT) * ROW_PX)}
                    timezone={timezone}
                    onOpen={() => onOpen(b.id)}
                    statusLabel={statusLabel(b.status)}
                  />
                ))}
            </div>
          </div>
        ))}
      </div>
    </DndContext>
  );
}

function Cell({ id, hour }: { id: string; hour: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={cn(hour && "border-t", isOver && "bg-secondary")}
      style={{ height: ROW_PX }}
    />
  );
}

function Block({
  booking,
  top,
  height,
  timezone,
  onOpen,
  statusLabel,
}: {
  booking: CalendarBooking;
  top: number;
  height: number;
  timezone: string;
  onOpen: () => void;
  statusLabel: string;
}) {
  const movable = booking.status === "pending" || booking.status === "confirmed";
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: booking.id,
    disabled: !movable,
  });
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...listeners}
      {...attributes}
      onClick={onOpen}
      aria-label={`${formatTimeOfDay(booking.start_at, timezone)} ${booking.customer_name}, ${booking.service_name}, ${statusLabel}`}
      className={cn(
        "absolute inset-x-1 overflow-hidden rounded-md border px-1.5 py-0.5 text-left text-xs shadow-sm",
        BOOKING_STYLES[booking.status],
        movable && "cursor-grab",
        isDragging && "z-20 opacity-80 shadow-lg",
      )}
      style={{
        top,
        height,
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
      }}
    >
      <span className="font-semibold">{formatTimeOfDay(booking.start_at, timezone)}</span>{" "}
      {booking.customer_name}
      <span className="block truncate opacity-80">{booking.service_name}</span>
    </button>
  );
}
