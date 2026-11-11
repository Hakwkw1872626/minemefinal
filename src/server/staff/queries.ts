import { db } from "@/server/db";
import { DomainError } from "@/server/admin/mutations";
import type { ShopAccess } from "@/server/rbac/access";
import { SYSTEM_ROLE_ORDER, effectivePermissions } from "@/server/rbac/permissions";

export async function listStaff(access: ShopAccess, shopId: string) {
  if (!access.perms.has("staff.view")) throw new DomainError("forbidden", 403);
  const [members, roles] = await Promise.all([
    db.shopMember.findMany({
      where: { shopId }, orderBy: [{ isOwner: "desc" }, { createdAt: "asc" }],
      include: { user: { select: { id: true, fullName: true, login: true, status: true, mustChangePassword: true } }, role: { select: { id: true, key: true, name: true, permissions: true } } },
    }),
    db.role.findMany({ where: { shopId }, include: { _count: { select: { members: true } } } }),
  ]);
  roles.sort((x, y) => {
    const ix = x.key ? SYSTEM_ROLE_ORDER.indexOf(x.key) : 99, iy = y.key ? SYSTEM_ROLE_ORDER.indexOf(y.key) : 99;
    return ix - iy || x.name.localeCompare(y.name);
  });
  return {
    roles: roles.map((r) => ({ id: r.id, key: r.key, name: r.name, isSystem: r.isSystem, permissions: r.permissions, members: r._count.members })),
    members: members.map((m) => ({
      id: m.id, userId: m.user.id, fullName: m.user.fullName, login: m.user.login, userBlocked: m.user.status === "BLOCKED",
      mustChange: m.user.mustChangePassword, active: m.active, isOwner: m.isOwner, isSelf: m.user.id === access.userId,
      role: { id: m.role.id, key: m.role.key, name: m.role.name },
      effective: [...effectivePermissions(m.role.permissions, m.grantedPerms, m.revokedPerms)],
      overrides: m.grantedPerms.length + m.revokedPerms.length,
    })),
  };
}
