import { clientIp } from "@/server/auth/origin";
import { shopApi } from "@/server/rbac/access";
import { deleteProduct, updateProduct } from "@/server/catalog/service";
import { getProduct } from "@/server/catalog/queries";
import { productUpdateSchema } from "@/server/catalog/schemas";
import { fail, json, readJson } from "@/lib/http";
import { handle } from "@/lib/api-route";

type Ctx = { params: Promise<{ shopId: string; id: string }> };

export async function GET(req: Request, ctx: Ctx) {
  return handle(async () => {
    const { shopId, id } = await ctx.params;
    const g = await shopApi(req, shopId, "products.view"); if (!g.ok) return g.error;
    const p = await getProduct(g.access, shopId, id);
    return p ? json({ ok: true, product: p }) : fail("not_found", 404);
  });
}

export async function PATCH(req: Request, ctx: Ctx) {
  return handle(async () => {
    const { shopId, id } = await ctx.params;
    const g = await shopApi(req, shopId, "products.edit"); if (!g.ok) return g.error;
    const parsed = productUpdateSchema.safeParse(await readJson(req));
    if (!parsed.success) return fail("validation", 400);
    await updateProduct({ ...g.access, ip: clientIp(req) }, shopId, id, parsed.data);
    return json({ ok: true });
  });
}

export async function DELETE(req: Request, ctx: Ctx) {
  return handle(async () => {
    const { shopId, id } = await ctx.params;
    const g = await shopApi(req, shopId, "products.delete"); if (!g.ok) return g.error;
    await deleteProduct({ ...g.access, ip: clientIp(req) }, shopId, id);
    return json({ ok: true });
  });
}
