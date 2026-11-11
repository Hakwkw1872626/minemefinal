import { clientIp } from "@/server/auth/origin";
import { shopApi } from "@/server/rbac/access";
import { deleteVariant, updateVariant } from "@/server/catalog/service";
import { variantUpdateSchema } from "@/server/catalog/schemas";
import { fail, json, readJson } from "@/lib/http";
import { handle } from "@/lib/api-route";

type Ctx = { params: Promise<{ shopId: string; id: string; variantId: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  return handle(async () => {
    const { shopId, id, variantId } = await ctx.params;
    const g = await shopApi(req, shopId, "products.edit"); if (!g.ok) return g.error;
    const parsed = variantUpdateSchema.safeParse(await readJson(req));
    if (!parsed.success) return fail("validation", 400);
    await updateVariant({ ...g.access, ip: clientIp(req) }, shopId, id, variantId, parsed.data);
    return json({ ok: true });
  });
}

export async function DELETE(req: Request, ctx: Ctx) {
  return handle(async () => {
    const { shopId, id, variantId } = await ctx.params;
    const g = await shopApi(req, shopId, "products.delete"); if (!g.ok) return g.error;
    await deleteVariant({ ...g.access, ip: clientIp(req) }, shopId, id, variantId);
    return json({ ok: true });
  });
}
