import { clientIp } from "@/server/auth/origin";
import { shopApi } from "@/server/rbac/access";
import { fail, json, readJson } from "@/lib/http";
import { handle } from "@/lib/api-route";
import { createInventory } from "@/server/stock/service";
import { inventoryCreateSchema } from "@/server/stock/schemas";

export async function POST(req: Request, ctx: { params: Promise<{ shopId: string }> }) {
  return handle(async () => {
    const { shopId } = await ctx.params;
    const g = await shopApi(req, shopId, "stock.inventory"); if (!g.ok) return g.error;
    const parsed = inventoryCreateSchema.safeParse((await readJson(req)) ?? {});
    if (!parsed.success) return fail("validation", 400);
    const id = await createInventory({ ...g.access, ip: clientIp(req) }, shopId, parsed.data.note);
    return json({ ok: true, id }, 201);
  });
}
