import { cookies } from "next/headers";
import { shopApi } from "@/server/rbac/access";
import { json } from "@/lib/http";
import { handle } from "@/lib/api-route";
import { LOCALE_COOKIE, isLocale } from "@/server/auth/config";
import { posCatalog } from "@/server/sales/queries";

/** Поиск для кассы на сервере: касса не грузит весь каталог, а запрашивает не более 60 подходящих вариантов. */
export async function GET(req: Request, ctx: { params: Promise<{ shopId: string }> }) {
  return handle(async () => {
    const { shopId } = await ctx.params;
    const g = await shopApi(req, shopId, "sales.create"); if (!g.ok) return g.error;
    const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 80);
    const c = (await cookies()).get(LOCALE_COOKIE)?.value;
    const items = await posCatalog(g.access, shopId, isLocale(c) ? c : "ru", q);
    return json({ ok: true, items });
  });
}
