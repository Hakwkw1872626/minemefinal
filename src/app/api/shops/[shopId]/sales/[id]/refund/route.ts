import { clientIp } from "@/server/auth/origin";
import { shopApi } from "@/server/rbac/access";
import { fail, json, readJson } from "@/lib/http";
import { handle } from "@/lib/api-route";
import { refundSale } from "@/server/sales/service";
import { refundSchema } from "@/server/sales/schemas";

export async function POST(req: Request, ctx: { params: Promise<{ shopId: string; id: string }> }) {
  return handle(async () => {
    const { shopId, id } = await ctx.params;
    const g = await shopApi(req, shopId, "sales.refund"); if (!g.ok) return g.error;
    const parsed = refundSchema.safeParse(await readJson(req));
    if (!parsed.success) return fail("validation", 400);
    const r = await refundSale({ ...g.access, ip: clientIp(req) }, shopId, id, parsed.data);
    return json({ ok: true, ...r });
  });
}
