import { clientIp } from "@/server/auth/origin";
import { shopApi } from "@/server/rbac/access";
import { fail, json, readJson } from "@/lib/http";
import { handle } from "@/lib/api-route";
import { createExpense } from "@/server/expenses/service";
import { expenseSchema } from "@/server/expenses/schemas";

export async function POST(req: Request, ctx: { params: Promise<{ shopId: string }> }) {
  return handle(async () => {
    const { shopId } = await ctx.params;
    const g = await shopApi(req, shopId, "expenses.create"); if (!g.ok) return g.error;
    const parsed = expenseSchema.safeParse(await readJson(req));
    if (!parsed.success) return fail("validation", 400);
    const id = await createExpense({ ...g.access, ip: clientIp(req) }, shopId, parsed.data);
    return json({ ok: true, id }, 201);
  });
}
