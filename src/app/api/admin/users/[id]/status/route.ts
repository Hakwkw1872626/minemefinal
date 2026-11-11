import { adminApi } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/origin";
import { setUserStatus } from "@/server/admin/mutations";
import { statusSchema } from "@/server/admin/schemas";
import { fail, json, readJson } from "@/lib/http";
import { handle } from "@/lib/api-route";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const g = await adminApi(req); if (!g.ok) return g.error;
    const parsed = statusSchema.safeParse(await readJson(req));
    if (!parsed.success) return fail("validation", 400);
    await setUserStatus({ id: g.session.id, ip: clientIp(req) }, (await ctx.params).id, parsed.data.status);
    return json({ ok: true });
  });
}
