import { z } from "zod";

export const GENDERS = ["BOY", "GIRL", "UNISEX"] as const;
export const AGE_GROUPS = ["NEWBORN", "INFANT", "TODDLER", "PRESCHOOL", "SCHOOL", "TEEN"] as const;
export const SIZE_GROUPS = ["MONTHS", "HEIGHT", "LETTER", "SHOE", "CUSTOM"] as const;

const id = z.string().min(1).max(40);
const money = z.coerce.number().int().min(0).max(10_000_000_000);
const qty = z.coerce.number().int().min(0).max(100_000);
const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || undefined);
const optNull = (max: number) => z.string().trim().max(max).nullable().optional().transform((v) => (v === undefined ? undefined : v || null));

export const variantInput = z.object({
  sizeId: id, colorId: id, salePrice: money, quantity: qty.default(0), unitCost: money.default(0),
});
const uniqueCombos = (v: { sizeId: string; colorId: string }[]) => new Set(v.map((x) => `${x.sizeId}:${x.colorId}`)).size === v.length;
const variantList = z.array(variantInput).min(1).max(200).refine(uniqueCombos);

export const productCreateSchema = z.object({
  name: z.string().trim().min(2).max(120), categoryId: id,
  sku: opt(40), brand: opt(60), gender: z.enum(GENDERS), ageGroup: z.enum(AGE_GROUPS).optional(),
  description: opt(1000), photoUrl: opt(500), variants: variantList,
});

export const productUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(), categoryId: id.optional(),
  sku: z.string().trim().min(1).max(40).optional(), brand: optNull(60), gender: z.enum(GENDERS).optional(),
  ageGroup: z.enum(AGE_GROUPS).nullable().optional(), description: optNull(1000), photoUrl: optNull(500),
});

export const variantsAddSchema = z.object({ variants: variantList });
export const variantUpdateSchema = z.object({
  salePrice: money.optional(), lowStockAt: z.number().int().min(0).max(1000).nullable().optional(),
});

export const categorySchema = z.object({ name: z.string().trim().min(2).max(40), nameUz: opt(40) });
export const sizeSchema = z.object({ sizeGroup: z.enum(SIZE_GROUPS), label: z.string().trim().min(1).max(20), labelUz: opt(20) });
export const colorSchema = z.object({
  name: z.string().trim().min(2).max(30), nameUz: opt(30), hex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});
