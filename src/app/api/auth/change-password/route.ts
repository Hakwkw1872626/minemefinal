import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/server/db";
import { clientIp, sameOrigin } from "@/server/auth/origin";
import { checkPasswordPolicy, hashPassword, verifyPassword } from "@/server/auth/password";
import { getSession, homeFor, makeSessionCookie } from "@/server/auth/session";
import { fail, json, readJson } from "@/lib/http";

const Body = z.object({ currentPassword: z.string().min(1).max(200), newPassword: z.string().min(1).max(200) });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("forbidden", 403);
  const session = await getSession();
  if (!session) return fail("unauthorized", 401);
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return fail("invalid", 400);
  const { currentPassword, newPassword } = parsed.data;

  const user = await db.user.findUniqueOrThrow({ where: { id: session.id } });
  if (!(await verifyPassword(currentPassword, user.passwordHash))) return fail("wrong_current", 400);
  const issue = checkPasswordPolicy(newPassword, user.login);
  if (issue) return fail(`password_${issue}`, 400);
  if (await verifyPassword(newPassword, user.passwordHash)) return fail("password_same", 400);

  const updated = await db.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(newPassword), mustChangePassword: false, sessionVersion: { increment: 1 }, failedLogins: 0 },
  });
  await db.auditLog.create({ data: { action: "auth.password_changed", userId: user.id, entity: "User", entityId: user.id, ip: clientIp(req) } });
  // Другие устройства разлогиниваются (sessionVersion), текущее получает новую сессию.
  (await cookies()).set(await makeSessionCookie(updated.id, updated.sessionVersion));
  return json({ ok: true, redirectTo: homeFor(updated) });
}
