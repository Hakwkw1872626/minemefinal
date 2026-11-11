import { clientIp } from "@/server/auth/origin";
import { shopApi } from "@/server/rbac/access";
import { fail, json, readJson } from "@/lib/http";
import { handle } from "@/lib/api-route";
import { deleteExpense, updateExpense } from "@/server/expenses/service";
import { expenseSchema } from "@/server/expenses/schemas";

type Ctx = { params: Promise<{ shopId: string; id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  return handle(async () => {
    const { shopId, id } = await ctx.params;
    const g = await shopApi(req, shopId, "expenses.edit"); if (!g.ok) return g.error;
    const parsed = expenseSchema.safeParse(await readJson(req));
    if (!parsed.success) return fail("validation", 400);
    await updateExpense({ ...g.access, ip: clientIp(req) }, shopId, id, parsed.data);
    return json({ ok: true });
  });
}

export async function DELETE(req: Request, ctx: Ctx) {
  return handle(async () => {
    const { shopId, id } = await ctx.params;
    const g = await shopApi(req, shopId, "expenses.delete"); if (!g.ok) return g.error;
    await deleteExpense({ ...g.access, ip: clientIp(req) }, shopId, id);
    return json({ ok: true });
  });
}
