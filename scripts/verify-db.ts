import "dotenv/config";
import { db } from "../src/server/db";

let failed = 0;
const ok = (name: string, cond: boolean, extra = "") => { console.log(`${cond ? "✅" : "❌"} ${name} ${extra}`); if (!cond) failed++; };

async function main() {
  const shop = await db.shop.findFirstOrThrow({ where: { name: "Demo Kids" } });
  const w = { shopId: shop.id };
  ok("21 категория", (await db.category.count({ where: w })) === 21);
  const sizes = await db.size.groupBy({ by: ["sizeGroup"], where: w, _count: true });
  const g = Object.fromEntries(sizes.map((s) => [s.sizeGroup, s._count]));
  ok("размеры: 7 мес / 21 рост / 5 букв / 20 обувь", g.MONTHS === 7 && g.HEIGHT === 21 && g.LETTER === 5 && g.SHOE === 20, JSON.stringify(g));
  ok("14 цветов", (await db.color.count({ where: w })) === 14);
  const roles = await db.role.findMany({ where: w });
  ok("5 системных ролей", roles.length === 5);
  const seller = roles.find((r) => r.key === "seller")!;
  ok("у продавца нет products.view_cost и reports.view_profit", !seller.permissions.includes("products.view_cost") && !seller.permissions.includes("reports.view_profit"));
  const uz = await db.category.findFirstOrThrow({ where: { ...w, name: "Футболки" } });
  ok("узбекское название категории", uz.nameUz === "Futbolkalar");

  // Ограничения целостности
  const cat = uz, size = await db.size.findFirstOrThrow({ where: { ...w, label: "92" } }), color = await db.color.findFirstOrThrow({ where: w });
  const product = await db.product.create({ data: { ...w, categoryId: cat.id, name: "Детская футболка", sku: "TS-001" } });
  await db.productVariant.create({ data: { ...w, productId: product.id, sizeId: size.id, colorId: color.id, salePrice: 100000n, quantity: 5 } });

  // Продажа без клиента (необязательное поле) + счётчик номеров
  const owner = await db.user.findUniqueOrThrow({ where: { login: "demo.owner" } });
  const { saleSeq } = await db.shop.update({ where: { id: shop.id }, data: { saleSeq: { increment: 1 } }, select: { saleSeq: true } });
  const sale = await db.sale.create({ data: { ...w, number: saleSeq, sellerId: owner.id, paymentMethod: "CASH", subtotal: 100000n, total: 100000n, cogsTotal: 60000n, idempotencyKey: "k-1" } });
  ok("продажа без клиента допустима", sale.customerId === null);
  const customer = await db.customer.create({ data: { ...w, name: "Мария", phone: "+998901234567" } });
  const sale2 = await db.sale.create({ data: { ...w, number: saleSeq + 1, sellerId: owner.id, customerId: customer.id, paymentMethod: "CARD", subtotal: 1n, total: 1n, cogsTotal: 0n, idempotencyKey: "k-2" } });
  ok("продажа с клиентом допустима", sale2.customerId === customer.id);

  console.log(failed ? `\n${failed} проверок не пройдено` : "\nВсе проверки пройдены");
  process.exitCode = failed ? 1 : 0;
}
main().finally(() => db.$disconnect());
