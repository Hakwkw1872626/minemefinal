import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/server/db";
import { LOCALES, LOCALE_COOKIE } from "@/server/auth/config";
import { sameOrigin } from "@/server/auth/origin";
import { getSession } from "@/server/auth/session";
import { fail, json, readJson } from "@/lib/http";

const Body = z.object({ locale: z.enum(LOCALES) });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("forbidden", 403);
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return fail("invalid", 400);
  (await cookies()).set(LOCALE_COOKIE, parsed.data.locale, { path: "/", maxAge: 365 * 86400, sameSite: "lax" });
  const session = await getSession();
  if (session) await db.user.update({ where: { id: session.id }, data: { locale: parsed.data.locale } });
  return json({ ok: true });
}
