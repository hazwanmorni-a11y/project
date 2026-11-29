import { z } from "zod";
import { CURRENCIES } from "../money";
import { normalizePhone } from "../phone";
import { checkSlug } from "../slug";
import { DEFAULT_TIMEZONE, isValidTimeZone } from "../time";
import { openingHoursSchema } from "../hours";

export const BUSINESS_CATEGORIES = [
  "food",
  "cafe",
  "barber_salon",
  "tailor",
  "tutor",
  "home_services",
  "retail",
  "other",
] as const;
export type BusinessCategory = (typeof BUSINESS_CATEGORIES)[number];

const SLUG_MESSAGES = {
  too_short: "At least 3 characters",
  too_long: "At most 40 characters",
  invalid: "Use lowercase letters, numbers and single hyphens",
  reserved: "This link name is reserved",
} as const;

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .superRefine((value, ctx) => {
    const problem = checkSlug(value);
    if (problem) ctx.addIssue({ code: "custom", message: SLUG_MESSAGES[problem] });
  });

export const whatsappNumberSchema = z
  .string()
  .trim()
  .transform((value, ctx) => {
    const e164 = normalizePhone(value);
    if (!e164) {
      ctx.addIssue({ code: "custom", message: "Enter a valid WhatsApp number, e.g. 712 3456" });
      return z.NEVER;
    }
    return e164;
  });

export const businessBasicsSchema = z.object({
  name: z.string().trim().min(2, "At least 2 characters").max(80, "At most 80 characters"),
  slug: slugSchema,
  category: z.enum(BUSINESS_CATEGORIES, { error: "Choose a category" }),
});

export const businessContactSchema = z.object({
  whatsapp_number: whatsappNumberSchema,
  address: z
    .string()
    .trim()
    .max(200, "At most 200 characters")
    .nullish()
    .transform((v) => (v ? v : null)),
});

export const businessSettingsSchema = z.object({
  currency: z.enum(CURRENCIES),
  timezone: z.string().default(DEFAULT_TIMEZONE).refine(isValidTimeZone, "Unknown time zone"),
  opening_hours: openingHoursSchema,
});

/** Full payload for creating a business (onboarding) or updating its profile. */
export const businessInputSchema = businessBasicsSchema
  .extend(businessContactSchema.shape)
  .extend(businessSettingsSchema.shape)
  .extend({
    is_public: z.boolean().default(true),
    order_prefix: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2,4}$/, "2 to 4 letters, e.g. WD")
      .optional(),
  });

export type BusinessInput = z.infer<typeof businessInputSchema>;
export type BusinessFormValues = z.input<typeof businessInputSchema>;

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email")),
});

export const profileSchema = z.object({
  full_name: z.string().trim().min(1, "Required").max(100),
});

export const logoPathSchema = z
  .string()
  .regex(/^[0-9a-f-]{36}\/logo-[a-z0-9]+\.(webp|png|jpe?g)$/, "Invalid logo path");
