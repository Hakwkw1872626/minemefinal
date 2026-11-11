import { redirect } from "next/navigation";
import { requireSession } from "@/server/auth/session";
import { requireShopAccess } from "./access";
import type { Permission } from "./permissions";

/** Контекст страницы магазина: магазин берётся из членства пользователя, право проверяется на сервере. */
export async function shopPage(perm: Permission) {
  const session = await requireSession();
  if (session.isSuperAdmin) redirect("/admin");
  const m = session.memberships[0];
  const { access } = await requireShopAccess(m.shopId, perm);
  return { session, shopId: m.shopId, shopName: m.shop.name, access };
}
