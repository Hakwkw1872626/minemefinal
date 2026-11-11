import { adminApi } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/origin";
import { updateShop } from "@/server/admin/mutations";
import { updateShopSchema } from "@/server/admin/schemas";
import { fail, json, readJson } from "@/lib/http";
import { handle } from "@/lib/api-route";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const g = await adminApi(req); if (!g.ok) return g.error;
    const parsed = updateShopSchema.safeParse(await readJson(req));
    if (!parsed.success) return fail("validation", 400);
    await updateShop({ id: g.session.id, ip: clientIp(req) }, (await ctx.params).id, parsed.data);
    return json({ ok: true });
  });
}
