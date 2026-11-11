import { clientIp } from "@/server/auth/origin";
import { shopApi } from "@/server/rbac/access";
import { createProduct } from "@/server/catalog/service";
import { productCreateSchema } from "@/server/catalog/schemas";
import { fail, json, readJson } from "@/lib/http";
import { handle } from "@/lib/api-route";

export async function POST(req: Request, ctx: { params: Promise<{ shopId: string }> }) {
  return handle(async () => {
    const { shopId } = await ctx.params;
    const g = await shopApi(req, shopId, "products.create"); if (!g.ok) return g.error;
    const parsed = productCreateSchema.safeParse(await readJson(req));
    if (!parsed.success) return fail("validation", 400);
    const r = await createProduct({ ...g.access, ip: clientIp(req) }, shopId, parsed.data);
    return json({ ok: true, productId: r.productId, sku: r.sku }, 201);
  });
}
