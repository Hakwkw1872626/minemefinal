// Этап 7: проверка продаж на реальном Postgres (после сида). Запуск: npx tsx scripts/test-sales.ts
import "dotenv/config";
import { db } from "../src/server/db";
import { createSale, refundSale } from "../src/server/sales/service";
import { PERMISSIONS } from "../src/server/rbac/permissions";

let failed = 0;
const ok = (name: string, cond: boolean, extra = "") => { console.log(`${cond ? "✅" : "❌"} ${name} ${extra}`); if (!cond) failed++; };
const code = async (p: Promise<unknown>) => { try { await p; return null; } catch (e) { return (e as { code?: string }).code ?? "error"; } };

async function main() {
  const shop = await db.shop.findFirstOrThrow();
  const user = await db.user.findFirstOrThrow({ where: { isSuperAdmin: true } });
  const a = { userId: user.id, isSuper: true, perms: new Set<string>(PERMISSIONS), memberId: null };
  const seller = { ...a, perms: new Set(["sales.create", "sales.view"]) };
  const cat = await db.category.findFirstOrThrow({ where: { shopId: shop.id } });
  const size = await db.size.findFirstOrThrow({ where: { shopId: shop.id } });
  const color = await db.color.findFirstOrThrow({ where: { shopId: shop.id } });
  const sku = `T7-${Date.now()}`;
  const p = await db.product.create({ data: { shopId: shop.id, categoryId: cat.id, name: "Тест продаж", sku } });
  const v = await db.productVariant.create({ data: { shopId: shop.id, productId: p.id, sizeId: size.id, colorId: color.id, salePrice: 100_000n, quantity: 5 } });
  await db.stockBatch.create({ data: { shopId: shop.id, variantId: v.id, unitCost: 60_000n, qtyReceived: 2, qtyRemaining: 2, receivedAt: new Date(Date.now() - 2000) } });
  await db.stockBatch.create({ data: { shopId: shop.id, variantId: v.id, unitCost: 70_000n, qtyReceived: 3, qtyRemaining: 3, receivedAt: new Date(Date.now() - 1000) } });
  for (const [q, c] of [[2, 60_000n], [3, 70_000n]] as const) await db.stockMovement.create({ data: { shopId: shop.id, variantId: v.id, type: "RECEIPT", qtyDelta: q, unitCost: c, userId: user.id } });
  const key = (s: string) => `t7-${Date.now()}-${s}`;

  // FIFO: 3 шт. = 2×60 000 + 1×70 000 = 190 000
  const s1 = await createSale(a, shop.id, { idempotencyKey: key("a"), paymentMethod: "CASH", items: [{ variantId: v.id, qty: 3, discount: 20_000 }] });
  const sale1 = await db.sale.findUniqueOrThrow({ where: { id: s1.id } });
  ok("FIFO: себестоимость по двум партиям", sale1.cogsTotal === 190_000n, String(sale1.cogsTotal));
  ok("скидка уменьшает выручку", sale1.total === 280_000n && sale1.discountTotal === 20_000n);

  // Идемпотентность
  const dup = await createSale(a, shop.id, { idempotencyKey: key("a"), paymentMethod: "CASH", items: [{ variantId: v.id, qty: 3, discount: 0 }] }).catch(() => null);
  ok("повтор с тем же ключом — одна продажа", dup === null || dup.id === s1.id);
  const k2 = key("dup"); const [d1, d2] = await Promise.allSettled([
    createSale(a, shop.id, { idempotencyKey: k2, paymentMethod: "CASH", items: [{ variantId: v.id, qty: 1, discount: 0 }] }),
    createSale(a, shop.id, { idempotencyKey: k2, paymentMethod: "CASH", items: [{ variantId: v.id, qty: 1, discount: 0 }] }),
  ]);
  ok("одновременный повтор: одна продажа в БД", (await db.sale.count({ where: { idempotencyKey: k2 } })) === 1, `${d1.status}/${d2.status}`);

  // Остаток 1: две одновременные продажи последней единицы
  const left = (await db.productVariant.findUniqueOrThrow({ where: { id: v.id } })).quantity;
  ok("остаток после продаж = 1", left === 1, String(left));
  const race = await Promise.allSettled([
    createSale(a, shop.id, { idempotencyKey: key("r1"), paymentMethod: "CASH", items: [{ variantId: v.id, qty: 1, discount: 0 }] }),
    createSale(a, shop.id, { idempotencyKey: key("r2"), paymentMethod: "CASH", items: [{ variantId: v.id, qty: 1, discount: 0 }] }),
  ]);
  ok("последняя единица: одна проходит, вторая — ошибка", race.filter((r) => r.status === "fulfilled").length === 1 && race.filter((r) => r.status === "rejected").length === 1);
  ok("остаток не ушёл в минус", (await db.productVariant.findUniqueOrThrow({ where: { id: v.id } })).quantity === 0);

  // Права
  ok("скидка без sales.discount запрещена", (await code(createSale(seller, shop.id, { idempotencyKey: key("d"), paymentMethod: "CASH", items: [{ variantId: v.id, qty: 1, discount: 1 }] }))) === "forbidden");
  ok("возврат без sales.refund запрещён", (await code(refundSale(seller, shop.id, s1.id, { items: [{ saleItemId: "x", qty: 1 }], restock: true }))) === "forbidden");

  // Возврат 2 шт. из продажи s1 (3 шт.): уходят в партию 70 000 (1 шт.) и 60 000 (1 шт.)
  const item = await db.saleItem.findFirstOrThrow({ where: { saleId: s1.id } });
  const r1 = await refundSale(a, shop.id, s1.id, { items: [{ saleItemId: item.id, qty: 2 }], restock: true });
  const ret = await db.saleReturn.findFirstOrThrow({ where: { saleId: s1.id } });
  ok("возврат: сумма с учётом скидки пропорционально", r1.refundTotal === 186_666, String(r1.refundTotal));
  ok("возврат: себестоимость возвращена по ценам партий", ret.cogsReturned === 130_000n, String(ret.cogsReturned));
  ok("возврат вернул остаток", (await db.productVariant.findUniqueOrThrow({ where: { id: v.id } })).quantity === 2);
  ok("возврат больше проданного отклонён", (await code(refundSale(a, shop.id, s1.id, { items: [{ saleItemId: item.id, qty: 2 }], restock: true }))) === "return_too_many");
  await refundSale(a, shop.id, s1.id, { items: [{ saleItemId: item.id, qty: 1 }], restock: false });
  const total = (await db.returnItem.aggregate({ where: { saleItemId: item.id }, _sum: { refund: true } }))._sum.refund;
  ok("сумма возвратов = сумме строки", total === 280_000n, String(total));
  ok("статус: возвращена полностью", (await db.sale.findUniqueOrThrow({ where: { id: s1.id } })).status === "RETURNED");
  ok("брак на склад не вернулся", (await db.productVariant.findUniqueOrThrow({ where: { id: v.id } })).quantity === 2);

  // Инвариант: остаток = сумма партий = сумма движений
  const fresh = await db.productVariant.findUniqueOrThrow({ where: { id: v.id }, include: { batches: true, movements: true } });
  ok("остаток = сумма партий", fresh.quantity === fresh.batches.reduce((s, b) => s + b.qtyRemaining, 0));
  const mv = fresh.movements.reduce((s, m) => s + m.qtyDelta, 0);
  ok("остаток = сумма движений", mv === fresh.quantity, String(mv));

  // Чужой магазин
  const other = await db.shop.findFirst({ where: { id: { not: shop.id } } });
  if (other) ok("продажа варианта чужого магазина отклонена", (await code(createSale(a, other.id, { idempotencyKey: key("x"), paymentMethod: "CASH", items: [{ variantId: v.id, qty: 1, discount: 0 }] }))) === "not_found");

  console.log(failed ? `\n${failed} проверок не пройдено` : "\nПродажи и возвраты работают корректно");
  await db.$disconnect(); process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
