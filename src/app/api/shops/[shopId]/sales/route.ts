import { clientIp } from "@/server/auth/origin";
import { shopApi } from "@/server/rbac/access";
import { fail, json, readJson } from "@/lib/http";
import { handle } from "@/lib/api-route";
import { createSale } from "@/server/sales/service";
import { saleSchema } from "@/server/sales/schemas";

export async function POST(req: Request, ctx: { params: Promise<{ shopId: string }> }) {
  return handle(async () => {
    const { shopId } = await ctx.params;
    const g = await shopApi(req, shopId, "sales.create"); if (!g.ok) return g.error;
    const parsed = saleSchema.safeParse(await readJson(req));
    if (!parsed.success) return fail("validation", 400);
    const r = await createSale({ ...g.access, ip: clientIp(req) }, shopId, parsed.data);
    return json({ ok: true, ...r }, r.duplicate ? 200 : 201);
  });
}
