import { clientIp } from "@/server/auth/origin";
import { shopApi } from "@/server/rbac/access";
import { fail, json, readJson } from "@/lib/http";
import { handle } from "@/lib/api-route";
import { closeInventory } from "@/server/stock/service";

export async function POST(req: Request, ctx: { params: Promise<{ shopId: string; id: string }> }) {
  return handle(async () => {
    const { shopId, id } = await ctx.params;
    const g = await shopApi(req, shopId, "stock.inventory"); if (!g.ok) return g.error;
    const r = await closeInventory({ ...g.access, ip: clientIp(req) }, shopId, id);
    return json({ ok: true, ...r });
  });
}
