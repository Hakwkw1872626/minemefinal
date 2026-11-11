// Этап 8: сверка прибыли на реальном Postgres (после сида). Запуск: npx tsx scripts/test-profit.ts
import "dotenv/config";
import { db } from "../src/server/db";
import { createSale, refundSale } from "../src/server/sales/service";
import { writeOffStock } from "../src/server/stock/service";
import { profitReport } from "../src/server/profit/service";
import { PERMISSIONS } from "../src/server/rbac/permissions";

let failed = 0;
const ok = (name: string, cond: boolean, extra = "") => { console.log(`${cond ? "✅" : "❌"} ${name} ${extra}`); if (!cond) failed++; };
const code = async (p: Promise<unknown>) => { try { await p; return null; } catch (e) { return (e as { code?: string }).code ?? "error"; } };

async function main() {
  const shop = await db.shop.findFirstOrThrow();
  const user = await db.user.findFirstOrThrow({ where: { isSuperAdmin: true } });
  const a = { userId: user.id, isSuper: true, perms: new Set<string>(PERMISSIONS), memberId: null };
  const noProfit = { ...a, perms: new Set(["sales.create", "sales.view", "reports.view"]) };
  const cat = await db.category.findFirstOrThrow({ where: { shopId: shop.id } });
  const size = await db.size.findFirstOrThrow({ where: { shopId: shop.id } });
  const color = await db.color.findFirstOrThrow({ where: { shopId: shop.id } });
  const p = await db.product.create({ data: { shopId: shop.id, categoryId: cat.id, name: "Тест прибыли", sku: `T8-${Date.now()}` } });
  const v = await db.productVariant.create({ data: { shopId: shop.id, productId: p.id, sizeId: size.id, colorId: color.id, salePrice: 100_000n, quantity: 5 } });
  const t0 = new Date(Date.now() - 1000);
  await db.stockBatch.create({ data: { shopId: shop.id, variantId: v.id, unitCost: 60_000n, qtyReceived: 2, qtyRemaining: 2, receivedAt: new Date(Date.now() - 2000) } });
  await db.stockBatch.create({ data: { shopId: shop.id, variantId: v.id, unitCost: 70_000n, qtyReceived: 3, qtyRemaining: 3, receivedAt: new Date(Date.now() - 1500) } });
  const win = () => ({ from: t0, to: new Date(Date.now() + 24 * 3600 * 1000) });
  const key = (s: string) => `t8-${Date.now()}-${s}`;

  const base = await profitReport(a, shop.id, win().from, win().to);
  const b = base.summary;

  // Продажа 3 шт.: FIFO 2×60 000 + 1×70 000 = 190 000, скидка 20 000 → выручка 280 000
  const s1 = await createSale(a, shop.id, { idempotencyKey: key("a"), paymentMethod: "CASH", items: [{ variantId: v.id, qty: 3, discount: 20_000 }] });
  let r = (await profitReport(a, shop.id, win().from, win().to)).summary;
  ok("выручка = 280 000 (скидка учтена)", r.revenue - b.revenue === 280_000, String(r.revenue - b.revenue));
  ok("себестоимость FIFO = 190 000", r.cogs - b.cogs === 190_000);
  ok("валовая = 90 000", r.gross - b.gross === 90_000);

  // Списание брака 1 шт.: самая старая партия с остатком — 70 000
  await writeOffStock(a, shop.id, { variantId: v.id, quantity: 1, reason: "брак" });
  r = (await profitReport(a, shop.id, win().from, win().to)).summary;
  ok("брак: потеря 70 000 по цене партии", r.writeOff - b.writeOff === 70_000, String(r.writeOff - b.writeOff));
  ok("брак вычтен из чистой прибыли", r.net - b.net === 90_000 - 70_000);

  // Расход 50 000 (и удалённый расход не считается)
  await db.expense.create({ data: { shopId: shop.id, title: "Аренда", category: "RENT", amount: 50_000n, date: new Date(), createdBy: user.id } });
  await db.expense.create({ data: { shopId: shop.id, title: "Удалён", category: "OTHER", amount: 999_999n, date: new Date(), createdBy: user.id, deletedAt: new Date() } });
  r = (await profitReport(a, shop.id, win().from, win().to)).summary;
  ok("расходы: 50 000, удалённые не считаются", r.expenses - b.expenses === 50_000);

  // Возврат 2 шт. на склад: возвращаем 186 666 выручки и 130 000 себестоимости
  const item = await db.saleItem.findFirstOrThrow({ where: { saleId: s1.id } });
  await refundSale(a, shop.id, s1.id, { items: [{ saleItemId: item.id, qty: 2 }], restock: true });
  const rep = await profitReport(a, shop.id, win().from, win().to);
  r = rep.summary;
  ok("итог: выручка 93 334", r.revenue - b.revenue === 93_334, String(r.revenue - b.revenue));
  ok("итог: себестоимость 60 000", r.cogs - b.cogs === 60_000);
  ok("итог: чистая прибыль −86 666", r.net - b.net === -86_666, String(r.net - b.net));

  // Сверка: сумма по дням = итог
  const sum = (k: "revenue" | "cogs" | "writeOff" | "expenses" | "net") => rep.byDay.reduce((s, d) => s + d[k], 0);
  ok("по дням: выручка/себестоимость/брак/расходы/чистая = итогу",
    sum("revenue") === r.revenue && sum("cogs") === r.cogs && sum("writeOff") === r.writeOff && sum("expenses") === r.expenses && sum("net") === r.net);
  const pr = rep.byProduct.find((x) => x.productId === p.id);
  ok("по товару: 1 шт., выручка 93 334, прибыль 33 334", !!pr && pr.qty === 1 && pr.revenue === 93_334 && pr.gross === 33_334, JSON.stringify(pr));

  // Возврат-брак после возврата на склад: не должен падать, себестоимость не возвращается
  const s2 = await createSale(a, shop.id, { idempotencyKey: key("b"), paymentMethod: "CASH", items: [{ variantId: v.id, qty: 2, discount: 0 }] });
  const it2 = await db.saleItem.findFirstOrThrow({ where: { saleId: s2.id } });
  await refundSale(a, shop.id, s2.id, { items: [{ saleItemId: it2.id, qty: 1 }], restock: false });
  const e = await code(refundSale(a, shop.id, s2.id, { items: [{ saleItemId: it2.id, qty: 1 }], restock: true }));
  ok("возврат на склад после возврата-брака проходит", e === null, String(e));
  const fresh = await db.productVariant.findUniqueOrThrow({ where: { id: v.id }, include: { batches: true } });
  ok("остаток = сумма партий", fresh.quantity === fresh.batches.reduce((s, x) => s + x.qtyRemaining, 0));

  // Права и изоляция
  ok("без reports.view_profit — запрещено", (await code(profitReport(noProfit, shop.id, win().from, win().to))) === "forbidden");
  const other = await db.shop.findFirst({ where: { id: { not: shop.id } } });
  if (other) {
    const o = (await profitReport(a, other.id, win().from, win().to)).summary;
    ok("прибыль другого магазина не включает наши данные", o.revenue === 0 && o.writeOff === 0);
  }

  console.log(failed ? `\n${failed} проверок не пройдено` : "\nПрибыль считается корректно");
  await db.$disconnect(); process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
