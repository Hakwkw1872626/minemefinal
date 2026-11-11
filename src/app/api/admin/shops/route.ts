import { adminApi } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/origin";
import { createShopWithOwner } from "@/server/admin/mutations";
import { createShopSchema, ownerPasswordIssue, validationCode } from "@/server/admin/schemas";
import { fail, json, readJson } from "@/lib/http";
import { handle } from "@/lib/api-route";

export async function POST(req: Request) {
  return handle(async () => {
    const g = await adminApi(req); if (!g.ok) return g.error;
    const body = await readJson(req);
    const parsed = createShopSchema.safeParse(body);
    if (!parsed.success) return fail(validationCode(parsed.error, body), 400);
    const issue = ownerPasswordIssue(parsed.data.owner.password, parsed.data.owner.login);
    if (issue) return fail(`password_${issue}`, 400);
    const r = await createShopWithOwner({ id: g.session.id, ip: clientIp(req) }, parsed.data);
    return json({ ok: true, shopId: r.shop.id, ownerLogin: r.ownerLogin, tempPassword: r.tempPassword }, 201);
  });
}
