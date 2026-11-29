import { z } from "zod";
import { parseMoneyToCents } from "../money";

const money = (label: string, { allowNegative = false } = {}) =>
  z
    .string()
    .trim()
    .transform((value, ctx) => {
      const cents = parseMoneyToCents(value === "" ? "0" : value);
      if (cents === null || (!allowNegative && cents < 0) || Math.abs(cents) > 10_000_000) {
        ctx.addIssue({ code: "custom", message: `Enter a valid ${label}, e.g. 1.50` });
        return z.NEVER;
      }
      return cents;
    });

export const choiceSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  label: z.string().trim().min(1, "Required").max(60),
  price_delta: money("price change", { allowNegative: true }),
});

export const optionGroupSchema = z
  .object({
    group_name: z.string().trim().min(1, "Required").max(40),
    required: z.boolean(),
    max_choices: z.coerce.number().int().min(1).max(20),
    choices: z.array(choiceSchema).min(1, "Add at least one choice").max(20),
  })
  .superRefine((g, ctx) => {
    if (g.max_choices > g.choices.length) {
      ctx.addIssue({
        code: "custom",
        path: ["max_choices"],
        message: "Cannot be more than the number of choices",
      });
    }
    const ids = new Set(g.choices.map((c) => c.id));
    if (ids.size !== g.choices.length)
      ctx.addIssue({ code: "custom", path: ["choices"], message: "Duplicate choice" });
  });

export const productSchema = z.object({
  id: z.string().uuid().nullish(),
  name: z.string().trim().min(1, "Required").max(80, "At most 80 characters"),
  description: z.string().trim().max(300, "At most 300 characters").default(""),
  price: money("price"),
  category_id: z
    .string()
    .nullish()
    .transform((v) => v || null)
    .pipe(z.string().uuid().nullable()),
  image_url: z
    .string()
    .nullish()
    .transform((v) => v || null),
  daily_limit: z
    .union([z.literal(""), z.coerce.number().int().min(1, "At least 1").max(100000)])
    .nullish()
    .transform((v) => (v === "" || v === undefined || v === null ? null : v)),
  is_available: z.boolean().default(true),
  options: z.array(optionGroupSchema).max(10).default([]),
});

export type ProductInput = z.infer<typeof productSchema>;
export type ProductFormValues = z.input<typeof productSchema>;

export const categoryNameSchema = z.string().trim().min(1, "Required").max(60, "At most 60 characters");
