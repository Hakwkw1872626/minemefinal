import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { DomainError } from "@/server/admin/mutations";
import type { ShopAccess } from "@/server/rbac/access";

const n = (v: bigint | number | null | undefined) => Number(v ?? 0);
const DAY_SQL = (col: string) => Prisma.raw(`to_char((("${col}" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tashkent'), 'YYYY-MM-DD')`);

export type ProfitSummary = {
  salesCount: number; subtotal: number; discount: number;
  revenue: number;       // Σ Sale.total − Σ SaleReturn.refundTotal
  cogs: number;          // Σ Sale.cogsTotal − Σ SaleReturn.cogsReturned
  gross: number;         // revenue − cogs
  writeOff: number;      // потери по себестоимости партий (WRITE_OFF)
  expenses: number;      // Σ Expense.amount (deletedAt IS NULL)
  net: number;           // gross − writeOff − expenses
  marginPct: number;     // gross / revenue × 100
};
export type ProfitDay = { day: string; revenue: number; cogs: number; gross: number; writeOff: number; expenses: number; net: number };
export type ProfitProduct = { productId: string; name: string; qty: number; revenue: number; cogs: number; gross: number };

/**
 * Прибыль магазина за период [from, to). Только при reports.view_profit — без права ничего не читается.
 * shopId приходит из сессии. Формулы — DATABASE_SCHEMA.md §6. Скидка уже внутри lineTotal/total.
 */
export async function profitReport(access: ShopAccess, shopId: string, from: Date, to: Date) {
  if (!access.perms.has("reports.view_profit")) throw new DomainError("forbidden", 403);
  const range = { gte: from, lt: to };

  const [sales, rets, expenses, writeOff, dSales, dRets, dRetCogs, dWo, dExp, pSales, pRets, pRetCogs] = await Promise.all([
    db.sale.aggregate({ where: { shopId, createdAt: range }, _sum: { total: true, cogsTotal: true, subtotal: true, discountTotal: true }, _count: true }),
    db.saleReturn.aggregate({ where: { shopId, createdAt: range }, _sum: { refundTotal: true, cogsReturned: true } }),
    db.expense.aggregate({ where: { shopId, deletedAt: null, date: range }, _sum: { amount: true } }),
    db.$queryRaw<{ v: bigint }[]>(Prisma.sql`
      SELECT COALESCE(SUM(-"qtyDelta" * COALESCE("unitCost", 0)), 0)::bigint AS v FROM "StockMovement"
      WHERE "shopId" = ${shopId} AND "type" = 'WRITE_OFF' AND "createdAt" >= ${from} AND "createdAt" < ${to}`),
    db.$queryRaw<{ d: string; t: bigint; c: bigint }[]>(Prisma.sql`
      SELECT ${DAY_SQL("createdAt")} AS d, SUM("total")::bigint AS t, SUM("cogsTotal")::bigint AS c FROM "Sale"
      WHERE "shopId" = ${shopId} AND "createdAt" >= ${from} AND "createdAt" < ${to} GROUP BY 1`),
    db.$queryRaw<{ d: string; r: bigint }[]>(Prisma.sql`
      SELECT ${DAY_SQL("createdAt")} AS d, SUM("refundTotal")::bigint AS r FROM "SaleReturn"
      WHERE "shopId" = ${shopId} AND "createdAt" >= ${from} AND "createdAt" < ${to} GROUP BY 1`),
    db.$queryRaw<{ d: string; c: bigint }[]>(Prisma.sql`
      SELECT ${DAY_SQL("createdAt")} AS d, SUM("cogsReturned")::bigint AS c FROM "SaleReturn"
      WHERE "shopId" = ${shopId} AND "createdAt" >= ${from} AND "createdAt" < ${to} GROUP BY 1`),
    db.$queryRaw<{ d: string; v: bigint }[]>(Prisma.sql`
      SELECT ${DAY_SQL("createdAt")} AS d, SUM(-"qtyDelta" * COALESCE("unitCost", 0))::bigint AS v FROM "StockMovement"
      WHERE "shopId" = ${shopId} AND "type" = 'WRITE_OFF' AND "createdAt" >= ${from} AND "createdAt" < ${to} GROUP BY 1`),
    db.$queryRaw<{ d: string; v: bigint }[]>(Prisma.sql`
      SELECT ${DAY_SQL("date")} AS d, SUM("amount")::bigint AS v FROM "Expense"
      WHERE "shopId" = ${shopId} AND "deletedAt" IS NULL AND "date" >= ${from} AND "date" < ${to} GROUP BY 1`),
    // По товарам: продано − возвращено (деньги по ReturnItem, себестоимость по движениям RETURN с ценой партии).
    db.$queryRaw<{ pid: string; name: string; q: bigint; r: bigint; c: bigint }[]>(Prisma.sql`
      SELECT p."id" AS pid, p."name" AS name, SUM(si."qty")::bigint AS q, SUM(si."lineTotal")::bigint AS r, SUM(si."cogs")::bigint AS c
      FROM "SaleItem" si JOIN "Sale" s ON s."id" = si."saleId" JOIN "ProductVariant" v ON v."id" = si."variantId" JOIN "Product" p ON p."id" = v."productId"
      WHERE s."shopId" = ${shopId} AND s."createdAt" >= ${from} AND s."createdAt" < ${to} GROUP BY p."id", p."name"`),
    db.$queryRaw<{ pid: string; q: bigint; r: bigint }[]>(Prisma.sql`
      SELECT v."productId" AS pid, SUM(ri."qty")::bigint AS q, SUM(ri."refund")::bigint AS r
      FROM "ReturnItem" ri JOIN "SaleReturn" sr ON sr."id" = ri."returnId" JOIN "SaleItem" si ON si."id" = ri."saleItemId" JOIN "ProductVariant" v ON v."id" = si."variantId"
      WHERE sr."shopId" = ${shopId} AND sr."createdAt" >= ${from} AND sr."createdAt" < ${to} GROUP BY v."productId"`),
    db.$queryRaw<{ pid: string; c: bigint }[]>(Prisma.sql`
      SELECT v."productId" AS pid, SUM("qtyDelta" * COALESCE("unitCost", 0))::bigint AS c
      FROM "StockMovement" m JOIN "ProductVariant" v ON v."id" = m."variantId"
      WHERE m."shopId" = ${shopId} AND m."type" = 'RETURN' AND m."createdAt" >= ${from} AND m."createdAt" < ${to} GROUP BY v."productId"`),
  ]);

  const revenue = n(sales._sum.total) - n(rets._sum.refundTotal);
  const cogs = n(sales._sum.cogsTotal) - n(rets._sum.cogsReturned);
  const gross = revenue - cogs;
  const wo = n(writeOff[0]?.v);
  const exp = n(expenses._sum.amount);
  const summary: ProfitSummary = {
    salesCount: sales._count, subtotal: n(sales._sum.subtotal), discount: n(sales._sum.discountTotal),
    revenue, cogs, gross, writeOff: wo, expenses: exp, net: gross - wo - exp,
    marginPct: revenue > 0 ? Math.round((gross / revenue) * 1000) / 10 : 0,
  };

  const days = new Map<string, ProfitDay>();
  const day = (d: string) => { let x = days.get(d); if (!x) { x = { day: d, revenue: 0, cogs: 0, gross: 0, writeOff: 0, expenses: 0, net: 0 }; days.set(d, x); } return x; };
  for (const r of dSales) { const x = day(r.d); x.revenue += n(r.t); x.cogs += n(r.c); }
  for (const r of dRets) day(r.d).revenue -= n(r.r);
  for (const r of dRetCogs) day(r.d).cogs -= n(r.c);
  for (const r of dWo) day(r.d).writeOff += n(r.v);
  for (const r of dExp) day(r.d).expenses += n(r.v);
  const byDay = [...days.values()].sort((a, b) => a.day.localeCompare(b.day)).map((x) => ({ ...x, gross: x.revenue - x.cogs, net: x.revenue - x.cogs - x.writeOff - x.expenses }));

  const prod = new Map<string, ProfitProduct>();
  for (const r of pSales) prod.set(r.pid, { productId: r.pid, name: r.name, qty: n(r.q), revenue: n(r.r), cogs: n(r.c), gross: 0 });
  for (const r of pRets) { const x = prod.get(r.pid) ?? { productId: r.pid, name: "—", qty: 0, revenue: 0, cogs: 0, gross: 0 }; x.qty -= n(r.q); x.revenue -= n(r.r); prod.set(r.pid, x); }
  for (const r of pRetCogs) { const x = prod.get(r.pid); if (x) x.cogs -= n(r.c); }
  const byProduct = [...prod.values()].map((x) => ({ ...x, gross: x.revenue - x.cogs })).sort((a, b) => b.gross - a.gross).slice(0, 20);

  return { summary, byDay, byProduct };
}
