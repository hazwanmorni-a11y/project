import { z } from "zod";
import { openingHoursSchema } from "../hours";
import { parseMoneyToCents } from "../money";
import { normalizePhone } from "../phone";
import { hhmmToMinutes } from "../time";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Use HH:MM");
const uuid = z.string().regex(/^[0-9a-f-]{36}$/i, "Invalid id");
const int = (min: number, max: number) => z.coerce.number().int().min(min).max(max);

export const BUSINESS_MODES = ["orders", "appointments", "both"] as const;
export type BusinessMode = (typeof BUSINESS_MODES)[number];
export const BOOKING_STEPS = [5, 10, 15, 20, 30, 60] as const;

export const scheduleSettingsSchema = z.object({
  mode: z.enum(BUSINESS_MODES),
  allow_asap: z.boolean(),
  booking_step_minutes: z.coerce
    .number()
    .refine((n) => (BOOKING_STEPS as readonly number[]).includes(n), "Choose a time step"),
  booking_lead_minutes: int(0, 10080),
  booking_horizon_days: int(1, 90),
  booking_change_cutoff_minutes: int(0, 10080),
  auto_confirm_bookings: z.boolean(),
});
export type ScheduleSettings = z.infer<typeof scheduleSettingsSchema>;

export const slotRuleSchema = z
  .object({
    weekdays: z.array(z.coerce.number().int().min(1).max(7)).min(1, "Pick at least one day"),
    start_time: hhmm,
    end_time: hhmm,
    slot_minutes: int(10, 240),
    max_orders_per_slot: int(1, 1000),
    lead_minutes: int(0, 10080),
    cutoff_time: z
      .union([z.literal(""), hhmm])
      .nullish()
      .transform((v) => v || null),
    cutoff_days_before: z.coerce.number().int().min(0).max(1),
  })
  .superRefine((r, ctx) => {
    const span = hhmmToMinutes(r.end_time) - hhmmToMinutes(r.start_time);
    if (span <= 0) ctx.addIssue({ code: "custom", path: ["end_time"], message: "End must be after start" });
    else if (span < r.slot_minutes)
      ctx.addIssue({ code: "custom", path: ["slot_minutes"], message: "Longer than the time window" });
  });
export const slotRulesSchema = z.array(slotRuleSchema).max(50);
export type SlotRuleInput = z.input<typeof slotRuleSchema>;

export const blackoutSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
  reason: z.string().trim().max(80).default(""),
});

export const serviceSchema = z.object({
  id: uuid.nullish(),
  name: z.string().trim().min(1, "Required").max(80),
  description: z.string().trim().max(300).default(""),
  duration_minutes: int(5, 600),
  buffer_minutes: int(0, 120),
  price: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const cents = parseMoneyToCents(v === "" ? "0" : v);
      if (cents === null || cents < 0) {
        ctx.addIssue({ code: "custom", message: "Enter a valid price, e.g. 8.00" });
        return z.NEVER;
      }
      return cents;
    }),
  is_active: z.boolean().default(true),
});
export type ServiceFormValues = z.input<typeof serviceSchema>;

/** Working hours: same shape as opening hours, but no past-midnight shifts. */
export const workingHoursSchema = openingHoursSchema.superRefine((hours, ctx) => {
  for (const [day, ranges] of Object.entries(hours)) {
    ranges.forEach((r, i) => {
      if (hhmmToMinutes(r.close) <= hhmmToMinutes(r.open)) {
        ctx.addIssue({ code: "custom", path: [day, i], message: "Working hours must end after they start" });
      }
    });
  }
});

const customer = {
  customer_name: z.string().trim().min(1, "Enter your name").max(80),
  customer_phone: z
    .string()
    .trim()
    .transform((value, ctx) => {
      const e164 = normalizePhone(value);
      if (!e164) {
        ctx.addIssue({ code: "custom", message: "Enter a valid phone number, e.g. 712 3456" });
        return z.NEVER;
      }
      return e164;
    }),
  notes: z
    .string()
    .trim()
    .max(300)
    .nullish()
    .transform((v) => v || null),
};

export const bookingRequestSchema = z.object({
  service_id: uuid,
  member_id: uuid.nullish().transform((v) => v || null),
  start_at: z.iso.datetime({ offset: true }),
  ...customer,
});

export const customerDetailsSchema = z.object(customer);
export type CustomerDetailsValues = z.input<typeof customerDetailsSchema>;

export const adminBookingSchema = z.object({
  service_id: uuid,
  member_id: uuid,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
  time: hhmm,
  ...customer,
});
export type AdminBookingValues = z.input<typeof adminBookingSchema>;
