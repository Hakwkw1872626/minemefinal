import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/server/db";
import { SESSION_COOKIE, SESSION_DAYS } from "./config";
import { signSessionToken, verifySessionToken } from "./token";

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: SESSION_DAYS * 24 * 3600,
};

export const makeSessionCookie = async (uid: string, sv: number) => ({
  name: SESSION_COOKIE, value: await signSessionToken({ uid, sv }), ...sessionCookieOptions,
});

/** Текущая сессия: токен проверяется И сверяется с БД (блокировка / смена пароля действуют сразу). */
export const getSession = cache(async () => {
  const claims = await verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  if (!claims) return null;
  const user = await db.user.findUnique({
    where: { id: claims.uid },
    select: {
      id: true, login: true, fullName: true, status: true, isSuperAdmin: true, locale: true, theme: true,
      mustChangePassword: true, sessionVersion: true,
      memberships: {
        where: { active: true, shop: { status: "ACTIVE" } },
        select: { id: true, shopId: true, isOwner: true, shop: { select: { name: true } }, role: { select: { key: true, name: true, permissions: true } }, grantedPerms: true, revokedPerms: true },
      },
    },
  });
  if (!user || user.status !== "ACTIVE" || user.sessionVersion !== claims.sv) return null;
  if (!user.isSuperAdmin && user.memberships.length === 0) return null;
  return user;
});

export async function requireSession() {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

export const homeFor = (u: { isSuperAdmin: boolean; mustChangePassword: boolean }) =>
  u.mustChangePassword ? "/change-password" : u.isSuperAdmin ? "/admin" : "/dashboard";

export async function requireSuperAdmin() {
  const s = await requireSession();
  if (!s.isSuperAdmin) redirect("/dashboard");
  return s;
}
