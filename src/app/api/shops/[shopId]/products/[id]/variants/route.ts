import { clientIp } from "@/server/auth/origin";
import { shopApi } from "@/server/rbac/access";
import { addVariants } from "@/server/catalog/service";
import { variantsAddSchema } from "@/server/catalog/schemas";
import { fail, json, readJson } from "@/lib/http";
import { handle } from "@/lib/api-route";

export async function POST(req: Request, ctx: { params: Promise<{ shopId: string; id: string }> }) {
  return handle(async () => {
    const { shopId, id } = await ctx.params;
    const g = await shopApi(req, shopId, "products.edit"); if (!g.ok) return g.error;
    const parsed = variantsAddSchema.safeParse(await readJson(req));
    if (!parsed.success) return fail("validation", 400);
    await addVariants({ ...g.access, ip: clientIp(req) }, shopId, id, parsed.data.variants);
    return json({ ok: true }, 201);
  });
}
