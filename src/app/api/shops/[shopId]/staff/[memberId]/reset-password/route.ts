import { clientIp } from "@/server/auth/origin";
import { shopApi } from "@/server/rbac/access";
import { resetMemberPassword } from "@/server/staff/service";
import { json } from "@/lib/http";
import { handle } from "@/lib/api-route";

export async function POST(req: Request, ctx: { params: Promise<{ shopId: string; memberId: string }> }) {
  return handle(async () => {
    const { shopId, memberId } = await ctx.params;
    const g = await shopApi(req, shopId, "staff.manage"); if (!g.ok) return g.error;
    const r = await resetMemberPassword({ ...g.access, ip: clientIp(req) }, shopId, memberId);
    return json({ ok: true, login: r.login, tempPassword: r.tempPassword });
  });
}
