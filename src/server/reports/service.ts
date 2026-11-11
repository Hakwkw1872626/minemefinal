import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { DomainError } from "@/server/admin/mutations";
import type { ShopAccess } from "@/server/rbac/access";
import { PERIODS, periodRange, type Period } from "@/lib/time";

const n = (v: bigint | number | null | undefined) => Number(v ?? 0);
const DAY_SQL = (col: string) => Prisma.raw(`to_char(((\"${col}\" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tashkent'), 'YYYY-MM-DD')`);
const DAY = 86_400_000;

/** Период из адресной строки: готовый (today/week/month/prevMonth) или свой from/to (YYYY-MM-DD, по Ташкенту, to включительно, не больше 366 дней). */
export function parseRange(sp: { period?: string; from?: string; to?: string }) {
  const ok = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(`${s}T00:00:00+05:00`).getTime());
  if (ok(sp.from) && ok(sp.to)) {
    const from = new Date(`${sp.from}T00:00:00+05:00`), to = new Date(new Date(`${sp.to}T00:00:00+05:00`).getTime() + DAY);
    if (to > from && to.getTime() - from.getTime() <= 366 * DAY) return { period: "custom" as const, from, to, fromStr: sp.from!, toStr: sp.to! };
  }
  const period: Period = PERIODS.includes(sp.period as Period) ? (sp.period as Period) : "month";
  const r = periodRange(period);
  return { period, from: r.from, to: r.to, fromStr: new Date(r.from.getTime() + 5 * 3600_000).toISOString().slice(0, 10), toStr: new Date(r.to.getTime() - DAY + 5 * 3600_000).toISOString().slice(0, 10) };
}

export type SalesReport = Awaited<ReturnType<typeof salesReport>>;

/**
 * Отчёт по продажам за [from, to). Нужно reports.view. Прибыль и себестоимость отдаются только при reports.view_profit,
 * расходы — при expenses.view, склад — при stock.view, стоимость склада — при products.view_cost: без права данные не читаются вообще.
 */
export async function salesReport(access: ShopAccess, shopId: string, from: Date, to: Date) {
  const has = (p: string) => access.perms.has(p);
  if (!has("reports.view")) throw new DomainError("forbidden", 403);
  const profit = has("reports.view_profit");
  const range = { gte: from, lt: to };

  const [agg, rets, dSales, dRets, pay, sellers, cats, prods, exp] = await Promise.all([
    db.sale.aggregate({ where: { shopId, createdAt: range }, _sum: { total: true, cogsTotal: true, discountTotal: true }, _count: true }),
    db.saleReturn.aggregate({ where: { shopId, createdAt: range }, _sum: { refundTotal: true, cogsReturned: true }, _count: true }),
    db.$queryRaw<{ d: string; t: bigint; c: bigint }[]>(Prisma.sql`
      SELECT ${DAY_SQL("createdAt")} AS d, SUM("total")::bigint AS t, COUNT(*)::bigint AS c FROM "Sale"
      WHERE "shopId" = ${shopId} AND "createdAt" >= ${from} AND "createdAt" < ${to} GROUP BY 1`),
    db.$queryRaw<{ d: string; r: bigint }[]>(Prisma.sql`
      SELECT ${DAY_SQL("createdAt")} AS d, SUM("refundTotal")::bigint AS r FROM "SaleReturn"
      WHERE "shopId" = ${shopId} AND "createdAt" >= ${from} AND "createdAt" < ${to} GROUP BY 1`),
    db.sale.groupBy({ by: ["paymentMethod"], where: { shopId, createdAt: range }, _sum: { total: true }, _count: true }),
    db.sale.groupBy({ by: ["sellerId"], where: { shopId, createdAt: range }, _sum: { total: true }, _count: true }),
    db.$queryRaw<{ name: string; qty: bigint; rev: bigint; cogs: bigint }[]>(Prisma.sql`
      SELECT i."categoryName" AS name, SUM(i."qty")::bigint AS qty, SUM(i."lineTotal")::bigint AS rev, SUM(i."cogs")::bigint AS cogs
      FROM "SaleItem" i JOIN "Sale" s ON s."id" = i."saleId"
      WHERE s."shopId" = ${shopId} AND s."createdAt" >= ${from} AND s."createdAt" < ${to} GROUP BY 1 ORDER BY rev DESC LIMIT 30`),
    db.$queryRaw<{ name: string; qty: bigint; rev: bigint; cogs: bigint }[]>(Prisma.sql`
      SELECT i."productName" AS name, SUM(i."qty")::bigint AS qty, SUM(i."lineTotal")::bigint AS rev, SUM(i."cogs")::bigint AS cogs
      FROM "SaleItem" i JOIN "Sale" s ON s."id" = i."saleId"
      WHERE s."shopId" = ${shopId} AND s."createdAt" >= ${from} AND s."createdAt" < ${to} GROUP BY 1 ORDER BY qty DESC, rev DESC LIMIT 20`),
    has("expenses.view") ? db.expense.groupBy({ by: ["category"], where: { shopId, deletedAt: null, date: range }, _sum: { amount: true } }) : Promise.resolve(null),
  ]);

  const names = sellers.length ? await db.user.findMany({ where: { id: { in: sellers.map((s) => s.sellerId) } }, select: { id: true, fullName: true } }) : [];
  const revenue = n(agg._sum.total) - n(rets._sum.refundTotal);
  const cogs = n(agg._sum.cogsTotal) - n(rets._sum.cogsReturned);
  const salesCount = agg._count;

  const days = new Map<string, { day: string; revenue: number; count: number }>();
  const day = (d: string) => { let x = days.get(d); if (!x) { x = { day: d, revenue: 0, count: 0 }; days.set(d, x); } return x; };
  for (const r of dSales) { const x = day(r.d); x.revenue += n(r.t); x.count += n(r.c); }
  for (const r of dRets) day(r.d).revenue -= n(r.r);

  const grossOf = (rev: number, c: number) => (profit ? rev - c : null);
  const stock = has("stock.view") ? await stockSummary(shopId, has("products.view_cost")) : null;

  return {
    summary: {
      salesCount, revenue, discount: n(agg._sum.discountTotal), avgCheck: salesCount ? Math.round(n(agg._sum.total) / salesCount) : 0,
      refunds: rets._count, refundTotal: n(rets._sum.refundTotal),
      cogs: profit ? cogs : null, gross: profit ? revenue - cogs : null,
      marginPct: profit && revenue > 0 ? Math.round(((revenue - cogs) / revenue) * 1000) / 10 : null,
    },
    byDay: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)),
    byPayment: pay.map((p) => ({ method: p.paymentMethod as string, count: p._count, total: n(p._sum.total) })).sort((a, b) => b.total - a.total),
    bySeller: sellers.map((s) => ({ name: names.find((u) => u.id === s.sellerId)?.fullName ?? "—", count: s._count, total: n(s._sum.total) })).sort((a, b) => b.total - a.total),
    byCategory: cats.map((c) => ({ name: c.name, qty: n(c.qty), revenue: n(c.rev), gross: grossOf(n(c.rev), n(c.cogs)) })),
    topProducts: prods.map((p) => ({ name: p.name, qty: n(p.qty), revenue: n(p.rev), gross: grossOf(n(p.rev), n(p.cogs)) })),
    expenses: exp ? exp.map((e) => ({ category: e.category as string, amount: n(e._sum.amount) })).sort((a, b) => b.amount - a.amount) : null,
    stock,
  };
}

async function stockSummary(shopId: string, withCost: boolean) {
  const [tot, low, val] = await Promise.all([
    db.$queryRaw<{ units: bigint; skus: bigint }[]>(Prisma.sql`
      SELECT COALESCE(SUM("quantity"),0)::bigint AS units, COUNT(*) FILTER (WHERE "quantity" > 0)::bigint AS skus
      FROM "ProductVariant" WHERE "shopId" = ${shopId} AND "deletedAt" IS NULL`),
    lowStock(shopId, 8),
    withCost ? db.$queryRaw<{ v: bigint }[]>(Prisma.sql`
      SELECT COALESCE(SUM("qtyRemaining" * "unitCost"),0)::bigint AS v FROM "StockBatch" WHERE "shopId" = ${shopId} AND "qtyRemaining" > 0`) : Promise.resolve(null),
  ]);
  return { units: n(tot[0]?.units), skus: n(tot[0]?.skus), lowCount: low.count, low: low.items, value: val ? n(val[0]?.v) : null };
}

export type LowItem = { name: string; size: string; sizeUz: string | null; color: string; colorUz: string | null; qty: number };

/** Варианты, у которых остаток ≤ порога (свой у варианта, иначе порог магазина). Порог 0 = «нет в наличии». */
export async function lowStock(shopId: string, limit: number) {
  const where = Prisma.sql`v."shopId" = ${shopId} AND v."deletedAt" IS NULL AND p."deletedAt" IS NULL AND v."quantity" <= COALESCE(v."lowStockAt", sh."lowStockThreshold")`;
  const [items, cnt] = await Promise.all([
    db.$queryRaw<{ name: string; size: string; sizeUz: string | null; color: string; colorUz: string | null; qty: number }[]>(Prisma.sql`
      SELECT p."name" AS name, z."label" AS size, z."labelUz" AS "sizeUz", c."name" AS color, c."nameUz" AS "colorUz", v."quantity" AS qty
      FROM "ProductVariant" v JOIN "Product" p ON p."id" = v."productId" JOIN "Shop" sh ON sh."id" = v."shopId"
      JOIN "Size" z ON z."id" = v."sizeId" JOIN "Color" c ON c."id" = v."colorId"
      WHERE ${where} ORDER BY v."quantity", p."name" LIMIT ${limit}`),
    db.$queryRaw<{ c: bigint }[]>(Prisma.sql`
      SELECT COUNT(*)::bigint AS c FROM "ProductVariant" v JOIN "Product" p ON p."id" = v."productId" JOIN "Shop" sh ON sh."id" = v."shopId" WHERE ${where}`),
  ]);
  return { items: items as LowItem[], count: n(cnt[0]?.c) };
}

/** Лёгкий запрос для главной: только выручка по дням (2 запроса вместо ~13 в полном отчёте). Нужно reports.view. */
export async function dailyRevenue(access: ShopAccess, shopId: string, from: Date, to: Date) {
  if (!access.perms.has("reports.view")) throw new DomainError("forbidden", 403);
  const [sales, rets] = await Promise.all([
    db.$queryRaw<{ d: string; t: bigint }[]>(Prisma.sql`
      SELECT ${DAY_SQL("createdAt")} AS d, SUM("total")::bigint AS t FROM "Sale"
      WHERE "shopId" = ${shopId} AND "createdAt" >= ${from} AND "createdAt" < ${to} GROUP BY 1`),
    db.$queryRaw<{ d: string; r: bigint }[]>(Prisma.sql`
      SELECT ${DAY_SQL("createdAt")} AS d, SUM("refundTotal")::bigint AS r FROM "SaleReturn"
      WHERE "shopId" = ${shopId} AND "createdAt" >= ${from} AND "createdAt" < ${to} GROUP BY 1`),
  ]);
  const days = new Map<string, number>();
  for (const r of sales) days.set(r.d, (days.get(r.d) ?? 0) + n(r.t));
  for (const r of rets) days.set(r.d, (days.get(r.d) ?? 0) - n(r.r));
  return [...days.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([day, revenue]) => ({ day, revenue }));
}
