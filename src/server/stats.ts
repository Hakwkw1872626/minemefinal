import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { tashkentRanges } from "@/lib/time";

export type ShopStats = {
  salesToday: number; revenueToday: number; revenueMonth: number;
  grossMonth: number; expensesMonth: number; writeOffMonth: number; netMonth: number; stockValue: number;
};
const n = (v: bigint | number | null | undefined) => Number(v ?? 0);

/**
 * Показатели магазинов. Формулы по ТЗ:
 * выручка = продажи − возвраты; валовая = выручка − себестоимость (за вычетом возвращённого);
 * чистая = валовая − списание брака − расходы.
 */
export async function shopStatsMap(shopIds: string[]): Promise<Map<string, ShopStats>> {
  const out = new Map<string, ShopStats>();
  const blank = (): ShopStats => ({ salesToday: 0, revenueToday: 0, revenueMonth: 0, grossMonth: 0, expensesMonth: 0, writeOffMonth: 0, netMonth: 0, stockValue: 0 });
  shopIds.forEach((id) => out.set(id, blank()));
  if (!shopIds.length) return out;
  const { dayStart, monthStart } = tashkentRanges();
  const inShops = { in: shopIds };

  const [salesM, salesD, retM, retD, exp, wo, stock] = await Promise.all([
    db.sale.groupBy({ by: ["shopId"], where: { shopId: inShops, createdAt: { gte: monthStart } }, _sum: { total: true, cogsTotal: true } }),
    db.sale.groupBy({ by: ["shopId"], where: { shopId: inShops, createdAt: { gte: dayStart } }, _sum: { total: true }, _count: true }),
    db.saleReturn.groupBy({ by: ["shopId"], where: { shopId: inShops, createdAt: { gte: monthStart } }, _sum: { refundTotal: true, cogsReturned: true } }),
    db.saleReturn.groupBy({ by: ["shopId"], where: { shopId: inShops, createdAt: { gte: dayStart } }, _sum: { refundTotal: true } }),
    db.expense.groupBy({ by: ["shopId"], where: { shopId: inShops, deletedAt: null, date: { gte: monthStart } }, _sum: { amount: true } }),
    db.$queryRaw<{ shopId: string; v: bigint }[]>(Prisma.sql`
      SELECT "shopId", COALESCE(SUM(-"qtyDelta" * COALESCE("unitCost", 0)), 0)::bigint AS v
      FROM "StockMovement" WHERE "shopId" = ANY(${shopIds}) AND "type" = 'WRITE_OFF' AND "createdAt" >= ${monthStart} GROUP BY "shopId"`),
    db.$queryRaw<{ shopId: string; v: bigint }[]>(Prisma.sql`
      SELECT "shopId", COALESCE(SUM("qtyRemaining" * "unitCost"), 0)::bigint AS v
      FROM "StockBatch" WHERE "shopId" = ANY(${shopIds}) GROUP BY "shopId"`),
  ]);

  const cogs = new Map<string, number>();
  for (const r of salesM) { const s = out.get(r.shopId)!; s.revenueMonth += n(r._sum.total); cogs.set(r.shopId, n(r._sum.cogsTotal)); }
  for (const r of retM) { const s = out.get(r.shopId)!; s.revenueMonth -= n(r._sum.refundTotal); cogs.set(r.shopId, (cogs.get(r.shopId) ?? 0) - n(r._sum.cogsReturned)); }
  for (const r of salesD) { const s = out.get(r.shopId)!; s.revenueToday += n(r._sum.total); s.salesToday = r._count; }
  for (const r of retD) out.get(r.shopId)!.revenueToday -= n(r._sum.refundTotal);
  for (const r of exp) out.get(r.shopId)!.expensesMonth = n(r._sum.amount);
  for (const r of wo) out.get(r.shopId)!.writeOffMonth = n(r.v);
  for (const r of stock) out.get(r.shopId)!.stockValue = n(r.v);
  for (const [id, s] of out) {
    s.grossMonth = s.revenueMonth - (cogs.get(id) ?? 0);
    s.netMonth = s.grossMonth - s.writeOffMonth - s.expensesMonth;
  }
  return out;
}

export const sumStats = (list: ShopStats[]): ShopStats =>
  list.reduce((a, s) => ({
    salesToday: a.salesToday + s.salesToday, revenueToday: a.revenueToday + s.revenueToday,
    revenueMonth: a.revenueMonth + s.revenueMonth, grossMonth: a.grossMonth + s.grossMonth,
    expensesMonth: a.expensesMonth + s.expensesMonth, writeOffMonth: a.writeOffMonth + s.writeOffMonth, netMonth: a.netMonth + s.netMonth, stockValue: a.stockValue + s.stockValue,
  }), { salesToday: 0, revenueToday: 0, revenueMonth: 0, grossMonth: 0, expensesMonth: 0, writeOffMonth: 0, netMonth: 0, stockValue: 0 });
