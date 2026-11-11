import { clientIp } from "@/server/auth/origin";
import { shopApi } from "@/server/rbac/access";
import { createRole } from "@/server/staff/service";
import { roleSchema } from "@/server/staff/schemas";
import { fail, json, readJson } from "@/lib/http";
import { handle } from "@/lib/api-route";

export async function POST(req: Request, ctx: { params: Promise<{ shopId: string }> }) {
  return handle(async () => {
    const { shopId } = await ctx.params;
    const g = await shopApi(req, shopId, "roles.manage"); if (!g.ok) return g.error;
    const parsed = roleSchema.safeParse(await readJson(req));
    if (!parsed.success) return fail("validation", 400);
    await createRole({ ...g.access, ip: clientIp(req) }, shopId, parsed.data);
    return json({ ok: true }, 201);
  });
}
