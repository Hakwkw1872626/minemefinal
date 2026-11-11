import { clientIp } from "@/server/auth/origin";
import { shopApi } from "@/server/rbac/access";
import { createDict, type DictKind } from "@/server/catalog/service";
import { categorySchema, colorSchema, sizeSchema } from "@/server/catalog/schemas";
import { fail, json, readJson } from "@/lib/http";
import { handle } from "@/lib/api-route";

const schemas = { categories: categorySchema, sizes: sizeSchema, colors: colorSchema };

export async function POST(req: Request, ctx: { params: Promise<{ shopId: string; kind: string }> }) {
  return handle(async () => {
    const { shopId, kind } = await ctx.params;
    if (!(kind in schemas)) return fail("not_found", 404);
    const g = await shopApi(req, shopId, "products.edit"); if (!g.ok) return g.error;
    const parsed = schemas[kind as DictKind].safeParse(await readJson(req));
    if (!parsed.success) return fail("validation", 400);
    await createDict({ ...g.access, ip: clientIp(req) }, shopId, kind as DictKind, parsed.data as Record<string, string | undefined>);
    return json({ ok: true }, 201);
  });
}
