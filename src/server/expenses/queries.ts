import { db } from "@/server/db";
import { DomainError } from "@/server/admin/mutations";
import type { ShopAccess } from "@/server/rbac/access";
import { EXPENSE_CATEGORIES, type ExpenseCat } from "./schemas";

export const EXPENSES_LIMIT = 200;
const dayStr = (d: Date) => new Date(d.getTime() + 5 * 3600_000).toISOString().slice(0, 10);

export type ExpenseRow = { id: string; title: string; category: ExpenseCat; amount: number; date: string; comment: string | null; by: string };

export async function listExpenses(access: ShopAccess, shopId: string, f: { from: Date; to: Date; category?: ExpenseCat; q?: string }) {
  if (!access.perms.has("expenses.view")) throw new DomainError("forbidden", 403);
  const where = {
    shopId, deletedAt: null, date: { gte: f.from, lt: f.to },
    ...(f.category ? { category: f.category } : {}),
    ...(f.q ? { OR: [{ title: { contains: f.q, mode: "insensitive" as const } }, { comment: { contains: f.q, mode: "insensitive" as const } }] } : {}),
  };
  const [rows, total, groups] = await Promise.all([
    db.expense.findMany({ where, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: EXPENSES_LIMIT, include: { user: { select: { fullName: true } } } }),
    db.expense.aggregate({ where, _sum: { amount: true }, _count: true }),
    db.expense.groupBy({ by: ["category"], where, _sum: { amount: true } }),
  ]);
  const items: ExpenseRow[] = rows.map((e) => ({ id: e.id, title: e.title, category: e.category as ExpenseCat, amount: Number(e.amount), date: dayStr(e.date), comment: e.comment, by: e.user.fullName }));
  const byCategory = EXPENSE_CATEGORIES.map((c) => ({ category: c, amount: Number(groups.find((g) => g.category === c)?._sum.amount ?? 0n) })).filter((x) => x.amount > 0);
  return { items, total: Number(total._sum.amount ?? 0n), count: total._count, byCategory };
}
