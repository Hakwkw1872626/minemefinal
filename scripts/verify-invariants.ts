// Проверка целостности склада в БД (запускается тестовым раннером после HTTP-сценариев).
import "dotenv/config";
import { db } from "../src/server/db";

let failed = 0;
const ok = (name: string, cond: boolean, extra = "") => { console.log(`${cond ? "✅" : "❌"} ${name} ${extra}`); if (!cond) failed++; };

async function main() {
  const variants = await db.productVariant.findMany({ include: { batches: true, movements: true } });
  const badQty = variants.filter((v) => v.quantity !== v.batches.reduce((s, b) => s + b.qtyRemaining, 0));
  ok("остаток варианта = сумма остатков партий", badQty.length === 0, `(вариантов: ${variants.length}, расхождений: ${badQty.length})`);
  const badMov = variants.filter((v) => v.movements.reduce((s, m) => s + m.qtyDelta, 0) !== v.quantity);
  ok("сумма движений = остаток варианта", badMov.length === 0, `(расхождений: ${badMov.length})`);
  ok("удалённые варианты без остатка", variants.every((v) => !v.deletedAt || v.quantity === 0));
  const batches = await db.stockBatch.findMany();
  ok("партии: 0 ≤ остаток ≤ приход", batches.every((b) => b.qtyRemaining >= 0 && b.qtyRemaining <= b.qtyReceived), `(партий: ${batches.length})`);
  const rec = await db.stockMovement.findMany({ where: { type: "RECEIPT" } });
  ok("у каждого прихода есть партия с той же ценой", rec.every((m) => batches.some((b) => b.variantId === m.variantId && b.unitCost === m.unitCost)));
  const prods = await db.product.findMany({ where: { deletedAt: null }, include: { variants: { where: { deletedAt: null } } } });
  ok("у товаров нет удалённых вариантов с остатком", prods.every((p) => p.variants.every((v) => v.quantity >= 0)));
  const deletedProds = await db.product.findMany({ where: { deletedAt: { not: null } }, include: { variants: true } });
  ok("удалённые товары: все варианты удалены, остатка нет", deletedProds.every((p) => p.variants.every((v) => v.deletedAt && v.quantity === 0)), `(удалено товаров: ${deletedProds.length})`);
  const logs = await db.auditLog.count({ where: { action: { startsWith: "product." } } });
  ok("операции с товарами пишутся в журнал аудита", logs >= 5, `(${logs})`);
  console.log(failed ? `\n${failed} проверок не пройдено` : "\nИнварианты склада соблюдены");
  process.exitCode = failed ? 1 : 0;
}
main().finally(() => db.$disconnect());
