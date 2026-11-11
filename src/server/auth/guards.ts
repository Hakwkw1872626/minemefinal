import { fail } from "@/lib/http";
import { sameOrigin } from "./origin";
import { getSession } from "./session";

/** Для API Super Admin: CSRF, авторизация и роль проверяются на сервере при каждом запросе. */
export async function adminApi(req: Request) {
  if (!sameOrigin(req)) return { ok: false as const, error: fail("forbidden", 403) };
  const session = await getSession();
  if (!session) return { ok: false as const, error: fail("unauthorized", 401) };
  if (!session.isSuperAdmin || session.mustChangePassword) return { ok: false as const, error: fail("forbidden", 403) };
  return { ok: true as const, session };
}
