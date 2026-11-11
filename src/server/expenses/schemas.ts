import { z } from "zod";

export const EXPENSE_CATEGORIES = ["RENT", "SALARY", "UTILITIES", "TRANSPORT", "ADVERTISING", "OTHER"] as const;
export type ExpenseCat = (typeof EXPENSE_CATEGORIES)[number];

/** Дата расхода — календарный день по Ташкенту (YYYY-MM-DD), без выдуманных дат (31 февраля) и без будущего дальше завтрашнего дня. */
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => {
  const d = new Date(`${s}T00:00:00+05:00`);
  return !Number.isNaN(d.getTime()) && new Date(d.getTime() + 5 * 3600_000).toISOString().slice(0, 10) === s;
}).refine((s) => new Date(`${s}T00:00:00+05:00`).getTime() <= Date.now() + 2 * 86_400_000);

export const expenseSchema = z.object({
  title: z.string().trim().min(2).max(120),
  category: z.enum(EXPENSE_CATEGORIES),
  amount: z.coerce.number().int().min(1).max(10_000_000_000),
  date: day,
  comment: z.string().trim().max(500).optional().transform((v) => v || undefined),
});
export type ExpenseInput = z.infer<typeof expenseSchema>;
