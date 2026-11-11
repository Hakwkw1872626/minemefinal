import { clientIp } from "@/server/auth/origin";
import { shopApi } from "@/server/rbac/access";
import { deleteDict, updateDict, type DictKind } from "@/server/catalog/service";
import { categorySchema, colorSchema, sizeSchema } from "@/server/catalog/schemas";
import { fail, json, readJson } from "@/lib/http";
import { handle } from "@/lib/api-route";

const schemas = { categories: categorySchema, sizes: sizeSchema, colors: colorSchema };
type Ctx = { params: Promise<{ shopId: string; kind: string; id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  return handle(async () => {
    const { shopId, kind, id } = await ctx.params;
    if (!(kind in schemas)) return fail("not_found", 404);
    const g = await shopApi(req, shopId, "products.edit"); if (!g.ok) return g.error;
    const parsed = schemas[kind as DictKind].safeParse(await readJson(req));
    if (!parsed.success) return fail("validation", 400);
    await updateDict({ ...g.access, ip: clientIp(req) }, shopId, kind as DictKind, id, parsed.data as Record<string, string | undefined>);
    return json({ ok: true });
  });
}

export async function DELETE(req: Request, ctx: Ctx) {
  return handle(async () => {
    const { shopId, kind, id } = await ctx.params;
    if (!(kind in schemas)) return fail("not_found", 404);
    const g = await shopApi(req, shopId, "products.edit"); if (!g.ok) return g.error;
    await deleteDict({ ...g.access, ip: clientIp(req) }, shopId, kind as DictKind, id);
    return json({ ok: true });
  });
}
