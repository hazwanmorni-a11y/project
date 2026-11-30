import { z } from "zod";
import { MAX_LINES, MAX_QTY } from "../catalog/cart";
import { normalizePhone } from "../phone";
import { ORDER_STATUSES } from "../orders/types";

const uuid = z.string().regex(/^[0-9a-f-]{36}$/i, "Invalid id");

export const checkoutSchema = z
  .object({
    customer_name: z.string().trim().min(1, "Enter your name").max(80, "At most 80 characters"),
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
    fulfilment: z.enum(["pickup", "delivery"]),
    address: z
      .string()
      .trim()
      .max(200, "At most 200 characters")
      .nullish()
      .transform((v) => v || null),
    notes: z
      .string()
      .trim()
      .max(300, "At most 300 characters")
      .nullish()
      .transform((v) => v || null),
    /** Pre-order slot start (ISO). Empty = as soon as possible. */
    scheduled_for: z
      .union([z.literal(""), z.iso.datetime({ offset: true })])
      .nullish()
      .transform((v) => v || null),
  })
  .superRefine((value, ctx) => {
    if (value.fulfilment === "delivery" && !value.address) {
      ctx.addIssue({ code: "custom", path: ["address"], message: "Enter a delivery address" });
    }
  });

export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type CheckoutFormValues = z.input<typeof checkoutSchema>;

export const orderItemsSchema = z
  .array(
    z.object({
      product_id: uuid,
      quantity: z.number().int().min(1).max(MAX_QTY),
      options: z
        .array(z.object({ option_id: uuid, choice_ids: z.array(z.string().min(1).max(40)).max(20) }))
        .max(20),
    }),
  )
  .min(1, "Your cart is empty")
  .max(MAX_LINES);

export const orderStatusSchema = z.enum(ORDER_STATUSES);

export const orderDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
