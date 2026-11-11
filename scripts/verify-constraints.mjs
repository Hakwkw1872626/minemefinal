// Проверка ограничений целостности миграции на чистом PGlite (raw SQL).
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const pg = await PGlite.create();
await pg.exec(readFileSync("prisma/migrations/20261108000000_init/migration.sql", "utf8"));
await pg.exec(`
 INSERT INTO "User"(id,login,"passwordHash","fullName","updatedAt") VALUES ('u1','o','h','O',now());
 INSERT INTO "Shop"(id,name,"ownerId","updatedAt") VALUES ('s1','S','u1',now());
 INSERT INTO "Category"(id,"shopId",name) VALUES ('c1','s1','C');
 INSERT INTO "Size"(id,"shopId","sizeGroup",label) VALUES ('z1','s1','HEIGHT','92');
 INSERT INTO "Color"(id,"shopId",name) VALUES ('k1','s1','Белый');
 INSERT INTO "Product"(id,"shopId","categoryId",name,sku,"updatedAt") VALUES ('p1','s1','c1','P','SKU1',now());
 INSERT INTO "ProductVariant"(id,"shopId","productId","sizeId","colorId","salePrice",quantity) VALUES ('v1','s1','p1','z1','k1',100000,5);
 INSERT INTO "StockBatch"(id,"shopId","variantId","unitCost","qtyReceived","qtyRemaining") VALUES ('b1','s1','v1',60000,5,5);
`);

let failed = 0;
async function mustFail(name, sql) {
  try { await pg.exec(sql); console.log("❌", name, "(ошибка не возникла)"); failed++; }
  catch { console.log("✅", name); }
}
const sale = (id, n, key) =>
  `INSERT INTO "Sale"(id,"shopId",number,"sellerId","paymentMethod",subtotal,total,"cogsTotal","idempotencyKey") VALUES ('${id}','s1',${n},'u1','CASH',1,1,0,'${key}')`;

await mustFail("остаток < 0", `UPDATE "ProductVariant" SET quantity = quantity - 6 WHERE id='v1'`);
await mustFail("партия: остаток > прихода", `UPDATE "StockBatch" SET "qtyRemaining"=6 WHERE id='b1'`);
await mustFail("партия: остаток < 0", `UPDATE "StockBatch" SET "qtyRemaining"=-1 WHERE id='b1'`);
await mustFail("дубль артикула в магазине", `INSERT INTO "Product"(id,"shopId","categoryId",name,sku,"updatedAt") VALUES ('p2','s1','c1','Dup','SKU1',now())`);
await mustFail("дубль цвет+размер", `INSERT INTO "ProductVariant"(id,"shopId","productId","sizeId","colorId","salePrice",quantity) VALUES ('v2','s1','p1','z1','k1',1,0)`);
await mustFail("расход = 0", `INSERT INTO "Expense"(id,"shopId",title,category,amount,date,"createdBy","updatedAt") VALUES ('e1','s1','x','RENT',0,now(),'u1',now())`);
await mustFail("цена продажи < 0", `UPDATE "ProductVariant" SET "salePrice"=-1 WHERE id='v1'`);

await pg.exec(sale("a1", 1, "k1"));
console.log("✅ продажа без клиента (customerId NULL) создана");
await mustFail("повтор idempotencyKey", sale("a2", 2, "k1"));
await mustFail("повтор номера продажи в магазине", sale("a3", 1, "k3"));

const rls = await pg.query(`SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='public' AND rowsecurity`);
const rlsOk = rls.rows[0].n === 21;
if (!rlsOk) failed++;
console.log(rlsOk ? "✅" : "❌", `RLS включён на ${rls.rows[0].n}/21 таблицах`);

console.log(failed ? `\n${failed} проверок не пройдено` : "\nВсе ограничения работают");
process.exit(failed ? 1 : 0);
