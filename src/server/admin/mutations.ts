import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { generateTempPassword } from "@/server/auth/temp-password";
import { hashPassword } from "@/server/auth/password";
import { provisionShopDefaults } from "@/server/seed/shop-defaults";

export class DomainError extends Error {
  constructor(public code: string, public status = 400) { super(code); }
}

type Actor = { id: string; ip?: string | null };
const audit = (tx: Prisma.TransactionClient, actor: Actor, action: string, entity: string, entityId: string, shopId: string | null, after?: object) =>
  tx.auditLog.create({ data: { action, userId: actor.id, shopId, entity, entityId, ip: actor.ip ?? null, after } });

export async function createShopWithOwner(
  actor: Actor,
  input: { name: string; address?: string; phone?: string; owner: { fullName: string; login: string; password?: string } },
) {
  const tempPassword = input.owner.password ?? generateTempPassword();
  const passwordHash = await hashPassword(tempPassword);
  try {
    const shop = await db.$transaction(async (tx) => {
      const owner = await tx.user.create({
        data: { login: input.owner.login, fullName: input.owner.fullName, passwordHash, mustChangePassword: true },
      });
      const shop = await tx.shop.create({
        data: { name: input.name, address: input.address || null, phone: input.phone || null, ownerId: owner.id },
      });
      await provisionShopDefaults(tx, shop.id);
      const role = await tx.role.findFirstOrThrow({ where: { shopId: shop.id, key: "owner" } });
      await tx.shopMember.create({ data: { shopId: shop.id, userId: owner.id, roleId: role.id, isOwner: true } });
      await audit(tx, actor, "shop.create", "Shop", shop.id, shop.id, { name: shop.name, owner: owner.login });
      return shop;
    });
    return { shop, ownerLogin: input.owner.login, tempPassword };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new DomainError("login_taken", 409);
    throw e;
  }
}

export async function updateShop(actor: Actor, id: string, data: { name: string; address?: string; phone?: string; lowStockThreshold: number }) {
  const exists = await db.shop.findUnique({ where: { id }, select: { id: true } });
  if (!exists) throw new DomainError("not_found", 404);
  return db.$transaction(async (tx) => {
    const shop = await tx.shop.update({
      where: { id },
      data: { name: data.name, address: data.address || null, phone: data.phone || null, lowStockThreshold: data.lowStockThreshold },
    });
    await audit(tx, actor, "shop.update", "Shop", id, id, data);
    return shop;
  });
}

export async function setShopStatus(actor: Actor, id: string, status: "ACTIVE" | "BLOCKED") {
  const exists = await db.shop.findUnique({ where: { id }, select: { id: true } });
  if (!exists) throw new DomainError("not_found", 404);
  return db.$transaction(async (tx) => {
    const shop = await tx.shop.update({ where: { id }, data: { status } });
    await audit(tx, actor, status === "BLOCKED" ? "shop.block" : "shop.activate", "Shop", id, id);
    return shop;
  });
}

async function targetUser(actor: Actor, id: string) {
  if (id === actor.id) throw new DomainError("self_action", 400);
  const user = await db.user.findUnique({ where: { id }, select: { id: true, login: true, isSuperAdmin: true } });
  if (!user) throw new DomainError("not_found", 404);
  if (user.isSuperAdmin) throw new DomainError("forbidden", 403);
  return user;
}

/** Сброс пароля: временный пароль, обязательная смена при входе, все сессии пользователя завершаются, снимается блокировка входа. */
export async function resetUserPassword(actor: Actor, id: string) {
  const user = await targetUser(actor, id);
  const tempPassword = generateTempPassword();
  const passwordHash = await hashPassword(tempPassword);
  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: { passwordHash, mustChangePassword: true, sessionVersion: { increment: 1 }, failedLogins: 0, lockedUntil: null },
    });
    await audit(tx, actor, "user.reset_password", "User", id, null);
  });
  return { login: user.login, tempPassword };
}

export async function setUserStatus(actor: Actor, id: string, status: "ACTIVE" | "BLOCKED") {
  await targetUser(actor, id);
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { status, sessionVersion: { increment: 1 } } });
    await audit(tx, actor, status === "BLOCKED" ? "user.block" : "user.activate", "User", id, null);
  });
}
