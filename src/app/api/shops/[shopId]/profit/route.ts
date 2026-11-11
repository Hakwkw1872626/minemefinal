import { shopApi } from "@/server/rbac/access";
import { json } from "@/lib/http";
import { handle } from "@/lib/api-route";
import { PERIODS, periodRange, type Period } from "@/lib/time";
import { profitReport } from "@/server/profit/service";

export async function GET(req: Request, ctx: { params: Promise<{ shopId: string }> }) {
  return handle(async () => {
    const { shopId } = await ctx.params;
    const g = await shopApi(req, shopId, "reports.view_profit"); if (!g.ok) return g.error;
    const p = new URL(req.url).searchParams.get("period") as Period;
    const { from, to } = periodRange(PERIODS.includes(p) ? p : "month");
    return json({ ok: true, ...(await profitReport(g.access, shopId, from, to)) });
  });
}
