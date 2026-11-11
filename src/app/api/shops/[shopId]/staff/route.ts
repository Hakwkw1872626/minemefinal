import { clientIp } from "@/server/auth/origin";
import { checkPasswordPolicy } from "@/server/auth/password";
import { shopApi } from "@/server/rbac/access";
import { createStaff } from "@/server/staff/service";
import { createStaffSchema } from "@/server/staff/schemas";
import { fail, json, readJson } from "@/lib/http";
import { handle } from "@/lib/api-route";

export async function POST(req: Request, ctx: { params: Promise<{ shopId: string }> }) {
  return handle(async () => {
    const { shopId } = await ctx.params;
    const g = await shopApi(req, shopId, "staff.manage"); if (!g.ok) return g.error;
    const parsed = createStaffSchema.safeParse(await readJson(req));
    if (!parsed.success) return fail(parsed.error.issues[0]?.path[0] === "login" ? "login_invalid" : "validation", 400);
    const issue = parsed.data.password ? checkPasswordPolicy(parsed.data.password, parsed.data.login) : null;
    if (issue) return fail(`password_${issue}`, 400);
    const r = await createStaff({ ...g.access, ip: clientIp(req) }, shopId, parsed.data);
    return json({ ok: true, login: r.login, tempPassword: r.tempPassword }, 201);
  });
}
