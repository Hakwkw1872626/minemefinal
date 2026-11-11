import { z } from "zod";

const id = z.string().min(1).max(40);
const qty = z.coerce.number().int().min(1).max(100_000);
const money = z.coerce.number().int().min(0).max(10_000_000_000);
const reason = z.string().trim().max(200).optional().transform((v) => v || undefined);
const reasonReq = z.string().trim().min(2).max(200);

export const receiptSchema = z.object({
  items: z.array(z.object({ variantId: id, quantity: qty, unitCost: money })).min(1).max(200)
    .refine((v) => new Set(v.map((x) => x.variantId)).size === v.length),
  note: reason,
});
export const adjustSchema = z.object({ variantId: id, direction: z.enum(["up", "down"]), quantity: qty, reason: reasonReq });
export const writeOffSchema = z.object({ variantId: id, quantity: qty, reason: reasonReq });
export const inventoryCreateSchema = z.object({ note: reason });
export const inventoryCountSchema = z.object({
  items: z.array(z.object({ variantId: id, countedQty: z.coerce.number().int().min(0).max(100_000).nullable() })).min(1).max(2000),
});
export const MOVEMENT_TYPES = ["RECEIPT", "ADJUST_UP", "ADJUST_DOWN", "SALE", "RETURN", "WRITE_OFF", "INVENTORY"] as const;
