// Демо-данные для скриншотов и разработки (только локально!): продажи, расходы, склад.
import "dotenv/config";
import { db } from "../src/server/db";

async function main() {
  const shop = await db.shop.findFirstOrThrow({ where: { name: "Demo Kids" } });
  const owner = await db.user.findUniqueOrThrow({ where: { login: "demo.owner" } });
  const w = { shopId: shop.id };
  const cat = await db.category.findFirstOrThrow({ where: { ...w, name: "Футболки" } });
  const size = await db.size.findFirstOrThrow({ where: { ...w, label: "92" } });
  const color = await db.color.findFirstOrThrow({ where: { ...w, name: "Белый" } });
  const p = await db.product.create({ data: { ...w, categoryId: cat.id, name: "Детская футболка", sku: "TS-001" } });
  const v = await db.productVariant.create({ data: { ...w, productId: p.id, sizeId: size.id, colorId: color.id, salePrice: 100000n, quantity: 18 } });
  await db.stockBatch.create({ data: { ...w, variantId: v.id, unitCost: 60000n, qtyReceived: 20, qtyRemaining: 18 } });
  for (let i = 1; i <= 3; i++) {
    await db.sale.create({ data: { ...w, number: i, sellerId: owner.id, paymentMethod: "CASH", subtotal: 100000n * BigInt(i), total: 100000n * BigInt(i), cogsTotal: 60000n * BigInt(i), idempotencyKey: `demo-${i}` } });
  }
  await db.expense.create({ data: { ...w, title: "Аренда", category: "RENT", amount: 150000n, date: new Date(), createdBy: owner.id } });
  const admin = await db.user.findUniqueOrThrow({ where: { login: "admin" } });
  void admin;
  console.log("demo data ok");
}
main().finally(() => db.$disconnect());
