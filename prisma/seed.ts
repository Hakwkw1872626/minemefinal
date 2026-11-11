import "dotenv/config";
import bcrypt from "bcryptjs";
import { db } from "../src/server/db";
import { provisionShopDefaults } from "../src/server/seed/shop-defaults";

async function main() {
  const login = process.env.SUPERADMIN_LOGIN;
  const password = process.env.SUPERADMIN_PASSWORD;
  if (!login || !password || password.length < 10) {
    throw new Error("Задайте SUPERADMIN_LOGIN и SUPERADMIN_PASSWORD (не короче 10 символов) в .env");
  }
  const exists = await db.user.findUnique({ where: { login: login.trim().toLowerCase() } });
  if (exists) {
    console.log(`Super Admin «${login}» уже существует — пропускаю.`);
  } else {
    await db.user.create({
      data: { login: login.trim().toLowerCase(), passwordHash: await bcrypt.hash(password, 12), fullName: "Super Admin", isSuperAdmin: true },
    });
    console.log(`Создан Super Admin «${login}».`);
  }

  if (process.env.SEED_DEMO === "1" && !(await db.shop.findFirst({ where: { name: "Demo Kids" } }))) {
    await db.$transaction(async (tx) => {
      const owner = await tx.user.create({
        data: { login: "demo.owner", passwordHash: await bcrypt.hash("Demo-owner-12345", 12), fullName: "Demo Owner" },
      });
      const shop = await tx.shop.create({ data: { name: "Demo Kids", ownerId: owner.id } });
      await provisionShopDefaults(tx, shop.id);
      const ownerRole = await tx.role.findFirstOrThrow({ where: { shopId: shop.id, key: "owner" } });
      await tx.shopMember.create({ data: { shopId: shop.id, userId: owner.id, roleId: ownerRole.id, isOwner: true } });
    });
    console.log("Создан демо-магазин «Demo Kids» (владелец demo.owner).");
  }
}

main().then(() => db.$disconnect()).catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
