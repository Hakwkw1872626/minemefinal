import { adminApi } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/origin";
import { resetUserPassword } from "@/server/admin/mutations";
import { json } from "@/lib/http";
import { handle } from "@/lib/api-route";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const g = await adminApi(req); if (!g.ok) return g.error;
    const r = await resetUserPassword({ id: g.session.id, ip: clientIp(req) }, (await ctx.params).id);
    return json({ ok: true, login: r.login, tempPassword: r.tempPassword });
  });
}
