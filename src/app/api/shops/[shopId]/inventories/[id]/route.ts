import { clientIp } from "@/server/auth/origin";
import { shopApi } from "@/server/rbac/access";
import { fail, json, readJson } from "@/lib/http";
import { handle } from "@/lib/api-route";
import { saveInventoryCounts } from "@/server/stock/service";
import { inventoryCountSchema } from "@/server/stock/schemas";

export async function PATCH(req: Request, ctx: { params: Promise<{ shopId: string; id: string }> }) {
  return handle(async () => {
    const { shopId, id } = await ctx.params;
    const g = await shopApi(req, shopId, "stock.inventory"); if (!g.ok) return g.error;
    const parsed = inventoryCountSchema.safeParse(await readJson(req));
    if (!parsed.success) return fail("validation", 400);
    await saveInventoryCounts({ ...g.access, ip: clientIp(req) }, shopId, id, parsed.data.items);
    return json({ ok: true });
  });
}
