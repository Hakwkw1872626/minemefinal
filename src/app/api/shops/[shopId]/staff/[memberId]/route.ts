import { clientIp } from "@/server/auth/origin";
import { shopApi } from "@/server/rbac/access";
import { updateMember } from "@/server/staff/service";
import { updateMemberSchema } from "@/server/staff/schemas";
import { fail, json, readJson } from "@/lib/http";
import { handle } from "@/lib/api-route";

export async function PATCH(req: Request, ctx: { params: Promise<{ shopId: string; memberId: string }> }) {
  return handle(async () => {
    const { shopId, memberId } = await ctx.params;
    const g = await shopApi(req, shopId, "staff.manage"); if (!g.ok) return g.error;
    const parsed = updateMemberSchema.safeParse(await readJson(req));
    if (!parsed.success) return fail("validation", 400);
    await updateMember({ ...g.access, ip: clientIp(req) }, shopId, memberId, parsed.data);
    return json({ ok: true });
  });
}
