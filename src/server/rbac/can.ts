import { effectivePermissions, type Permission } from "./permissions";

type SessionLike = {
  isSuperAdmin: boolean;
  memberships: { shopId: string; role: { permissions: string[] }; grantedPerms: string[]; revokedPerms: string[] }[];
};

/** Есть ли у пользователя право в конкретном магазине (Super Admin — везде). */
export function can(s: SessionLike, shopId: string, perm: Permission): boolean {
  if (s.isSuperAdmin) return true;
  const m = s.memberships.find((x) => x.shopId === shopId);
  return !!m && effectivePermissions(m.role.permissions, m.grantedPerms, m.revokedPerms).has(perm);
}
