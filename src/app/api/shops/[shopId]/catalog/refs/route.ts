import { shopApi } from "@/server/rbac/access";
import { getRefs } from "@/server/catalog/queries";
import { json } from "@/lib/http";
import { handle } from "@/lib/api-route";

export async function GET(req: Request, ctx: { params: Promise<{ shopId: string }> }) {
  return handle(async () => {
    const { shopId } = await ctx.params;
    const g = await shopApi(req, shopId, "products.view"); if (!g.ok) return g.error;
    return json({ ok: true, ...(await getRefs(g.access, shopId)) });
  });
}
