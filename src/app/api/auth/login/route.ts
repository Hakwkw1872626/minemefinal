import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/server/db";
import { authenticate } from "@/server/auth/authenticate";
import { LOCALE_COOKIE, isLocale } from "@/server/auth/config";
import { clientIp, sameOrigin } from "@/server/auth/origin";
import { homeFor, makeSessionCookie } from "@/server/auth/session";
import { fail, json, readJson } from "@/lib/http";

const Body = z.object({ login: z.string().min(1).max(64), password: z.string().min(1).max(200) });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("forbidden", 403);
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return fail("invalid", 400);

  const res = await authenticate(parsed.data.login, parsed.data.password, clientIp(req));
  if (!res.ok) return fail(res.code, res.code === "locked" ? 429 : 401, res.minutes ? { minutes: res.minutes } : {});

  const jar = await cookies();
  // Язык: если пользователь выбрал его на этом устройстве — сохраняем в профиль; иначе берём сохранённый.
  const chosen = jar.get(LOCALE_COOKIE)?.value;
  let locale = res.user.locale;
  if (isLocale(chosen) && chosen !== locale) {
    locale = chosen;
    await db.user.update({ where: { id: res.user.id }, data: { locale } });
  }
  jar.set(LOCALE_COOKIE, locale, { path: "/", maxAge: 365 * 86400, sameSite: "lax" });
  jar.set(await makeSessionCookie(res.user.id, res.user.sessionVersion));
  return json({ ok: true, redirectTo: homeFor(res.user) });
}
