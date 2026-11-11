import { clientIp } from "@/server/auth/origin";
import { shopApi } from "@/server/rbac/access";
import { deleteRole, updateRole } from "@/server/staff/service";
import { roleSchema } from "@/server/staff/schemas";
import { fail, json, readJson } from "@/lib/http";
import { handle } from "@/lib/api-route";

type Ctx = { params: Promise<{ shopId: string; roleId: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  return handle(async () => {
    const { shopId, roleId } = await ctx.params;
    const g = await shopApi(req, shopId, "roles.manage"); if (!g.ok) return g.error;
    const parsed = roleSchema.safeParse(await readJson(req));
    if (!parsed.success) return fail("validation", 400);
    await updateRole({ ...g.access, ip: clientIp(req) }, shopId, roleId, parsed.data);
    return json({ ok: true });
  });
}

export async function DELETE(req: Request, ctx: Ctx) {
  return handle(async () => {
    const { shopId, roleId } = await ctx.params;
    const g = await shopApi(req, shopId, "roles.manage"); if (!g.ok) return g.error;
    await deleteRole({ ...g.access, ip: clientIp(req) }, shopId, roleId);
    return json({ ok: true });
  });
}
