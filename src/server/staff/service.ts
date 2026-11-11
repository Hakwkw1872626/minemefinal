import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { DomainError } from "@/server/admin/mutations";
import { hashPassword } from "@/server/auth/password";
import { generateTempPassword } from "@/server/auth/temp-password";
import type { ShopAccess } from "@/server/rbac/access";

export type Actor = ShopAccess & { ip?: string | null };

const holdsAll = (a: Actor, perms: string[]) => perms.every((p) => a.perms.has(p));
const need = (a: Actor, perm: string) => { if (!a.perms.has(perm)) throw new DomainError("forbidden", 403); };
const audit = (tx: Prisma.TransactionClient, a: Actor, shopId: string, action: string, entity: string, entityId: string, after?: object) =>
  tx.auditLog.create({ data: { action, userId: a.userId, shopId, entity, entityId, ip: a.ip ?? null, after } });

async function loadMember(shopId: string, memberId: string) {
  const m = await db.shopMember.findFirst({ where: { id: memberId, shopId }, include: { user: true, role: true } });
  if (!m) throw new DomainError("not_found", 404);
  return m;
}

/** Кого можно трогать: не себя; владельца — только Super Admin. */
function assertManageable(a: Actor, m: { userId: string; isOwner: boolean }) {
  need(a, "staff.manage");
  if (m.userId === a.userId) throw new DomainError("self_action", 400);
  if (m.isOwner && !a.isSuper) throw new DomainError("owner_protected", 403);
}

export async function createStaff(a: Actor, shopId: string, input: { fullName: string; login: string; roleId: string; password?: string }) {
  need(a, "staff.manage");
  const role = await db.role.findFirst({ where: { id: input.roleId, shopId } });
  if (!role) throw new DomainError("role_invalid", 400);
  if (role.key === "owner") throw new DomainError("owner_protected", 403);
  if (!holdsAll(a, role.permissions)) throw new DomainError("cannot_escalate", 403);
  const tempPassword = input.password ?? generateTempPassword();
  const passwordHash = await hashPassword(tempPassword);
  try {
    await db.$transaction(async (tx) => {
      const user = await tx.user.create({ data: { login: input.login, fullName: input.fullName, passwordHash, mustChangePassword: true } });
      const member = await tx.shopMember.create({ data: { shopId, userId: user.id, roleId: role.id } });
      await audit(tx, a, shopId, "staff.create", "ShopMember", member.id, { login: user.login, role: role.name });
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new DomainError("login_taken", 409);
    throw e;
  }
  return { login: input.login, tempPassword };
}

/** permissions — итоговый набор прав сотрудника; отличия от роли сохраняются как индивидуальные выдачи/запреты. */
export async function updateMember(a: Actor, shopId: string, memberId: string, input: { fullName?: string; roleId?: string; permissions?: string[] }) {
  const m = await loadMember(shopId, memberId);
  assertManageable(a, m);
  if (m.isOwner && (input.roleId || input.permissions)) throw new DomainError("owner_protected", 403);

  let role = m.role;
  const roleChanged = !!input.roleId && input.roleId !== m.roleId;
  if (roleChanged) {
    const r = await db.role.findFirst({ where: { id: input.roleId, shopId } });
    if (!r) throw new DomainError("role_invalid", 400);
    if (r.key === "owner") throw new DomainError("owner_protected", 403);
    if (!holdsAll(a, r.permissions)) throw new DomainError("cannot_escalate", 403);
    role = r;
  }
  let granted = roleChanged ? [] : m.grantedPerms;
  let revoked = roleChanged ? [] : m.revokedPerms;
  if (input.permissions) {
    const want = new Set(input.permissions);
    granted = input.permissions.filter((p) => !role.permissions.includes(p));
    revoked = role.permissions.filter((p) => !want.has(p));
    if (!holdsAll(a, granted)) throw new DomainError("cannot_escalate", 403);
  }
  await db.$transaction(async (tx) => {
    await tx.shopMember.update({ where: { id: m.id }, data: { roleId: role.id, grantedPerms: granted, revokedPerms: revoked } });
    if (input.fullName && input.fullName !== m.user.fullName) await tx.user.update({ where: { id: m.userId }, data: { fullName: input.fullName } });
    await audit(tx, a, shopId, "staff.update", "ShopMember", m.id, { role: role.name, granted, revoked });
  });
}

export async function setMemberActive(a: Actor, shopId: string, memberId: string, active: boolean) {
  const m = await loadMember(shopId, memberId);
  assertManageable(a, m);
  await db.$transaction(async (tx) => {
    await tx.shopMember.update({ where: { id: m.id }, data: { active } });
    await audit(tx, a, shopId, active ? "staff.activate" : "staff.block", "ShopMember", m.id);
  });
}

export async function resetMemberPassword(a: Actor, shopId: string, memberId: string) {
  const m = await loadMember(shopId, memberId);
  assertManageable(a, m);
  if (!a.isSuper) {
    const others = await db.shopMember.count({ where: { userId: m.userId, shopId: { not: shopId } } });
    if (others > 0) throw new DomainError("shared_user", 403);
  }
  const tempPassword = generateTempPassword();
  const passwordHash = await hashPassword(tempPassword);
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: m.userId }, data: { passwordHash, mustChangePassword: true, sessionVersion: { increment: 1 }, failedLogins: 0, lockedUntil: null } });
    await audit(tx, a, shopId, "staff.reset_password", "ShopMember", m.id);
  });
  return { login: m.user.login, tempPassword };
}

// ── Роли ──
export async function createRole(a: Actor, shopId: string, input: { name: string; permissions: string[] }) {
  need(a, "roles.manage");
  if (!holdsAll(a, input.permissions)) throw new DomainError("cannot_escalate", 403);
  try {
    await db.$transaction(async (tx) => {
      const r = await tx.role.create({ data: { shopId, name: input.name, permissions: input.permissions } });
      await audit(tx, a, shopId, "role.create", "Role", r.id, { name: r.name, permissions: r.permissions });
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new DomainError("role_exists", 409);
    throw e;
  }
}

async function loadCustomRole(shopId: string, roleId: string) {
  const r = await db.role.findFirst({ where: { id: roleId, shopId } });
  if (!r) throw new DomainError("not_found", 404);
  if (r.isSystem) throw new DomainError("role_system", 403);
  return r;
}

export async function updateRole(a: Actor, shopId: string, roleId: string, input: { name: string; permissions: string[] }) {
  need(a, "roles.manage");
  const r = await loadCustomRole(shopId, roleId);
  if (!holdsAll(a, input.permissions)) throw new DomainError("cannot_escalate", 403);
  try {
    await db.$transaction(async (tx) => {
      await tx.role.update({ where: { id: r.id }, data: { name: input.name, permissions: input.permissions } });
      await audit(tx, a, shopId, "role.update", "Role", r.id, input);
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new DomainError("role_exists", 409);
    throw e;
  }
}

export async function deleteRole(a: Actor, shopId: string, roleId: string) {
  need(a, "roles.manage");
  const r = await loadCustomRole(shopId, roleId);
  if ((await db.shopMember.count({ where: { roleId: r.id } })) > 0) throw new DomainError("role_in_use", 409);
  await db.$transaction(async (tx) => {
    await tx.role.delete({ where: { id: r.id } });
    await audit(tx, a, shopId, "role.delete", "Role", r.id, { name: r.name });
  });
}
