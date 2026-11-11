import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { DomainError } from "@/server/admin/mutations";
import type { Actor } from "@/server/staff/service";
import type { ExpenseInput } from "./schemas";

const need = (a: Actor, perm: string) => { if (!a.perms.has(perm)) throw new DomainError("forbidden", 403); };
const audit = (tx: Prisma.TransactionClient, a: Actor, shopId: string, action: string, id: string, before?: object, after?: object) =>
  tx.auditLog.create({ data: { action, userId: a.userId, shopId, entity: "Expense", entityId: id, ip: a.ip ?? null, before, after } });
const snap = (e: { title: string; category: string; amount: bigint; date: Date; comment: string | null }) =>
  ({ title: e.title, category: e.category, amount: e.amount.toString(), date: e.date.toISOString(), comment: e.comment });
const toDate = (s: string) => new Date(`${s}T00:00:00+05:00`); // начало дня по Ташкенту

export async function createExpense(a: Actor, shopId: string, input: ExpenseInput) {
  need(a, "expenses.create");
  return db.$transaction(async (tx) => {
    const e = await tx.expense.create({ data: { shopId, title: input.title, category: input.category, amount: BigInt(input.amount), date: toDate(input.date), comment: input.comment ?? null, createdBy: a.userId } });
    await audit(tx, a, shopId, "expense.create", e.id, undefined, snap(e));
    return e.id;
  });
}

/** shopId всегда входит в условие: расход чужого магазина → 404. */
export async function updateExpense(a: Actor, shopId: string, id: string, input: ExpenseInput) {
  need(a, "expenses.edit");
  await db.$transaction(async (tx) => {
    const old = await tx.expense.findFirst({ where: { id, shopId, deletedAt: null } });
    if (!old) throw new DomainError("not_found", 404);
    const e = await tx.expense.update({ where: { id }, data: { title: input.title, category: input.category, amount: BigInt(input.amount), date: toDate(input.date), comment: input.comment ?? null } });
    await audit(tx, a, shopId, "expense.update", id, snap(old), snap(e));
  });
}

/** Мягкое удаление: запись остаётся в БД и журнале, но не входит в прибыль. */
export async function deleteExpense(a: Actor, shopId: string, id: string) {
  need(a, "expenses.delete");
  await db.$transaction(async (tx) => {
    const old = await tx.expense.findFirst({ where: { id, shopId, deletedAt: null } });
    if (!old) throw new DomainError("not_found", 404);
    await tx.expense.update({ where: { id }, data: { deletedAt: new Date() } });
    await audit(tx, a, shopId, "expense.delete", id, snap(old));
  });
}
