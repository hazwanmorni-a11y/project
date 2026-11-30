import { getTranslations } from "next-intl/server";
import { BlackoutEditor } from "@/components/schedule/blackout-editor";
import { ScheduleSettingsForm } from "@/components/schedule/schedule-settings-form";
import { SlotRulesEditor, type RuleRow } from "@/components/schedule/slot-rules-editor";
import { WorkingHoursEditor } from "@/components/schedule/working-hours-editor";
import { Alert } from "@/components/ui/alert";
import { getBusinessContext } from "@/lib/auth";
import { emptyHours, type OpeningHours } from "@/lib/hours";
import { isoToWeekday } from "@/lib/schedule/dates";
import { createClient } from "@/lib/supabase/server";

const hhmm = (t: string) => t.slice(0, 5);

/** Rows with identical settings on different days become one rule with several weekdays. */
function groupRules(rows: RuleRow[]) {
  const groups = new Map<string, RuleRow & { weekdays: number[] }>();
  for (const r of rows) {
    const key = [
      r.start_time,
      r.end_time,
      r.slot_minutes,
      r.max_orders_per_slot,
      r.lead_minutes,
      r.cutoff_time,
      r.cutoff_days_before,
    ].join("|");
    const g = groups.get(key);
    if (g) g.weekdays.push(r.weekday);
    else groups.set(key, { ...r, weekdays: [r.weekday] });
  }
  return [...groups.values()].map((g) => ({
    start_time: g.start_time,
    end_time: g.end_time,
    slot_minutes: g.slot_minutes,
    max_orders_per_slot: g.max_orders_per_slot,
    lead_minutes: g.lead_minutes,
    cutoff_time: g.cutoff_time,
    cutoff_days_before: g.cutoff_days_before,
    weekdays: g.weekdays.sort(),
  }));
}

export default async function SchedulePage({ params }: PageProps<"/app/[businessId]/settings/schedule">) {
  const { businessId } = await params;
  const { business, role, user } = await getBusinessContext(businessId);
  const t = await getTranslations("schedule");
  const isOwner = role === "owner";
  const supabase = await createClient();
  const [{ data: rules }, { data: blackouts }, { data: availability }, { data: team }] = await Promise.all([
    supabase
      .from("slot_rules")
      .select("*")
      .eq("business_id", businessId)
      .order("weekday")
      .order("start_time"),
    supabase.from("blackout_dates").select("id, date, reason").eq("business_id", businessId).order("date"),
    supabase
      .from("staff_availability")
      .select("user_id, weekday, start_time, end_time")
      .eq("business_id", businessId),
    supabase.rpc("list_team", { p_business_id: businessId }),
  ]);

  const hoursByMember: Record<string, OpeningHours> = {};
  for (const m of team ?? []) hoursByMember[m.user_id] = emptyHours();
  for (const a of availability ?? []) {
    const h = (hoursByMember[a.user_id] ??= emptyHours());
    h[isoToWeekday(a.weekday)].push({ open: hhmm(a.start_time), close: hhmm(a.end_time) });
  }
  const members = (team ?? [])
    .filter((m) => isOwner || m.user_id === user.id)
    .map((m) => ({ id: m.user_id, name: m.full_name || m.email }));

  return (
    <div className="grid grid-cols-1 gap-6">
      <div>
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </div>
      {!isOwner ? <Alert>{t("staffNote")}</Alert> : null}
      {isOwner ? (
        <ScheduleSettingsForm
          businessId={businessId}
          initial={{
            mode: business.mode,
            allow_asap: business.allow_asap,
            booking_step_minutes: business.booking_step_minutes,
            booking_lead_minutes: business.booking_lead_minutes,
            booking_horizon_days: business.booking_horizon_days,
            booking_change_cutoff_minutes: business.booking_change_cutoff_minutes,
            auto_confirm_bookings: business.auto_confirm_bookings,
          }}
        />
      ) : null}
      {isOwner && business.mode !== "appointments" ? (
        <SlotRulesEditor
          businessId={businessId}
          initial={groupRules((rules ?? []) as RuleRow[]).map((r) => ({
            weekdays: r.weekdays,
            start_time: hhmm(r.start_time),
            end_time: hhmm(r.end_time),
            slot_minutes: r.slot_minutes,
            max_orders_per_slot: r.max_orders_per_slot,
            lead_minutes: r.lead_minutes,
            cutoff_time: r.cutoff_time ? hhmm(r.cutoff_time) : "",
            cutoff_days_before: r.cutoff_days_before,
          }))}
        />
      ) : null}
      {isOwner ? <BlackoutEditor businessId={businessId} dates={blackouts ?? []} /> : null}
      {business.mode !== "orders" ? (
        <WorkingHoursEditor businessId={businessId} members={members} hoursByMember={hoursByMember} />
      ) : null}
    </div>
  );
}
