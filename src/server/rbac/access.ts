import { redirect } from "next/navigation";
import { fail } from "@/lib/http";
import { sameOrigin } from "@/server/auth/origin";
import { getSession } from "@/server/auth/session";
import { PERMISSIONS, effectivePermissions, type Permission } from "./permissions";

export type ShopAccess = { userId: string; isSuper: boolean; perms: Set<string>; memberId: string | null };
type Session = NonNullable<Awaited<ReturnType<typeof getSession>>>;

/** Права пользователя в конкретном магазине. null — доступа к магазину нет. Super Admin имеет все права везде. */
export function accessFor(session: Session, shopId: string): ShopAccess | null {
  if (session.isSuperAdmin) return { userId: session.id, isSuper: true, perms: new Set(PERMISSIONS), memberId: null };
  const m = session.memberships.find((x) => x.shopId === shopId);
  if (!m) return null;
  return { userId: session.id, isSuper: false, perms: effectivePermissions(m.role.permissions, m.grantedPerms, m.revokedPerms), memberId: m.id };
}

/** Для страниц: shopId берётся из сессии/URL и ВСЕГДА сверяется с членством пользователя. */
export async function requireShopAccess(shopId: string, perm: Permission) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mustChangePassword) redirect("/change-password");
  const access = accessFor(session, shopId);
  if (!access || !access.perms.has(perm)) redirect(session.isSuperAdmin ? "/admin" : "/dashboard");
  return { session, access };
}

/** Для API: тот же ответ 403 и при отсутствии доступа к магазину, и при нехватке права (магазин не раскрывается). */
export async function shopApi(req: Request, shopId: string, perm: Permission) {
  // Origin обязателен только для изменяющих запросов (браузер не шлёт его при обычном GET с того же сайта).
  const safe = req.method === "GET" || req.method === "HEAD";
  if (!safe && !sameOrigin(req)) return { ok: false as const, error: fail("forbidden", 403) };
  const session = await getSession();
  if (!session) return { ok: false as const, error: fail("unauthorized", 401) };
  if (session.mustChangePassword) return { ok: false as const, error: fail("forbidden", 403) };
  const access = accessFor(session, shopId);
  if (!access || !access.perms.has(perm)) return { ok: false as const, error: fail("forbidden", 403) };
  return { ok: true as const, session, access };
}
