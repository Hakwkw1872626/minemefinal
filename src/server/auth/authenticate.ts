import { db } from "@/server/db";
import { LOCK_MINUTES, MAX_FAILED_LOGINS } from "./config";
import { dummyHash, verifyPassword } from "./password";

export type AuthFailure = "invalid" | "locked" | "blocked" | "no_access";
export type AuthResult =
  | { ok: true; user: { id: string; fullName: string; isSuperAdmin: boolean; mustChangePassword: boolean; sessionVersion: number; locale: string } }
  | { ok: false; code: AuthFailure; minutes?: number };

export const normalizeLogin = (v: string) => v.trim().toLowerCase();

async function audit(action: string, userId: string | null, ip: string | null, after?: object) {
  await db.auditLog.create({ data: { action, userId, entity: "User", entityId: userId, ip, after } }).catch(() => {});
}

/** Проверка логина и пароля с блокировкой после серии неудач. Сообщения не раскрывают, существует ли логин. */
export async function authenticate(loginRaw: string, password: string, ip: string | null = null): Promise<AuthResult> {
  const login = normalizeLogin(loginRaw);
  const user = await db.user.findUnique({ where: { login } });

  if (!user) {
    await verifyPassword(password, await dummyHash());
    await audit("auth.login_failed", null, ip, { login: login.slice(0, 64) });
    return { ok: false, code: "invalid" };
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const minutes = Math.max(1, Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000));
    return { ok: false, code: "locked", minutes };
  }

  if (!(await verifyPassword(password, user.passwordHash))) {
    const { failedLogins } = await db.user.update({
      where: { id: user.id }, data: { failedLogins: { increment: 1 } }, select: { failedLogins: true },
    });
    if (failedLogins >= MAX_FAILED_LOGINS) {
      await db.user.update({
        where: { id: user.id }, data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60000) },
      });
      await audit("auth.locked", user.id, ip);
      return { ok: false, code: "locked", minutes: LOCK_MINUTES };
    }
    await audit("auth.login_failed", user.id, ip);
    return { ok: false, code: "invalid" };
  }

  if (user.status === "BLOCKED") return { ok: false, code: "blocked" };

  if (!user.isSuperAdmin) {
    const active = await db.shopMember.count({ where: { userId: user.id, active: true, shop: { status: "ACTIVE" } } });
    if (!active) return { ok: false, code: "no_access" };
  }

  await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  await audit("auth.login", user.id, ip);
  return {
    ok: true,
    user: {
      id: user.id, fullName: user.fullName, isSuperAdmin: user.isSuperAdmin,
      mustChangePassword: user.mustChangePassword, sessionVersion: user.sessionVersion, locale: user.locale,
    },
  };
}
