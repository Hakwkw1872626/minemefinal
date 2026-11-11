import { clientIp } from "@/server/auth/origin";
import { shopApi } from "@/server/rbac/access";
import { fail, json, readJson } from "@/lib/http";
import { handle } from "@/lib/api-route";
import { writeOffStock } from "@/server/stock/service";
import { writeOffSchema } from "@/server/stock/schemas";

export async function POST(req: Request, ctx: { params: Promise<{ shopId: string }> }) {
  return handle(async () => {
    const { shopId } = await ctx.params;
    const g = await shopApi(req, shopId, "stock.writeoff"); if (!g.ok) return g.error;
    const parsed = writeOffSchema.safeParse(await readJson(req));
    if (!parsed.success) return fail("validation", 400);
    await writeOffStock({ ...g.access, ip: clientIp(req) }, shopId, parsed.data);
    return json({ ok: true }, 200);
  });
}
