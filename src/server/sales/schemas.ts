import { z } from "zod";

const id = z.string().min(1).max(40);
const money = z.coerce.number().int().min(0).max(10_000_000_000);

export const saleSchema = z.object({
  idempotencyKey: z.string().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/),
  paymentMethod: z.enum(["CASH", "CARD", "TRANSFER", "OTHER"]),
  items: z.array(z.object({
    variantId: id,
    qty: z.coerce.number().int().min(1).max(10_000),
    discount: money.default(0), // скидка на строку, сумма
  })).min(1).max(100).refine((v) => new Set(v.map((x) => x.variantId)).size === v.length),
  note: z.string().trim().max(300).optional().transform((v) => v || undefined),
  customerName: z.string().trim().max(80).optional().transform((v) => v || undefined),
  customerPhone: z.string().trim().max(30).optional().transform((v) => v || undefined),
});

export const refundSchema = z.object({
  items: z.array(z.object({ saleItemId: id, qty: z.coerce.number().int().min(1).max(10_000) })).min(1).max(100)
    .refine((v) => new Set(v.map((x) => x.saleItemId)).size === v.length),
  restock: z.boolean().default(true), // false = брак, на склад не возвращается
  reason: z.string().trim().max(200).optional().transform((v) => v || undefined),
});
