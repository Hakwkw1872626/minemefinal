import ExcelJS from "exceljs";
import { getLocale, getTranslations } from "next-intl/server";
import { shopApi } from "@/server/rbac/access";
import { fail } from "@/lib/http";
import { handle } from "@/lib/api-route";
import { parseRange, salesReport } from "@/server/reports/service";

export const runtime = "nodejs";

/** Excel-выгрузка. Нужны reports.view И reports.export; колонки прибыли/расходов/склада — только при соответствующих правах (их данные не читаются). */
export async function GET(req: Request, ctx: { params: Promise<{ shopId: string }> }) {
  return handle(async () => {
    const { shopId } = await ctx.params;
    const g = await shopApi(req, shopId, "reports.export"); if (!g.ok) return g.error;
    if (!g.access.perms.has("reports.view")) return fail("forbidden", 403);
    const u = new URL(req.url);
    const r = parseRange({ period: u.searchParams.get("period") ?? undefined, from: u.searchParams.get("from") ?? undefined, to: u.searchParams.get("to") ?? undefined });
    const [t, locale] = await Promise.all([getTranslations("reports"), getLocale()]);
    const rep = await salesReport(g.access, shopId, r.from, r.to);
    const s = rep.summary;

    const wb = new ExcelJS.Workbook();
    const sheet = (name: string, head: string[], rows: (string | number | null)[][]) => {
      const ws = wb.addWorksheet(name.slice(0, 31));
      ws.addRow(head).font = { bold: true };
      rows.forEach((x) => ws.addRow(x));
      ws.columns.forEach((c, i) => { c.width = i === 0 ? 34 : 18; });
      ws.eachRow((row) => row.eachCell((c) => { if (typeof c.value === "number") c.numFmt = "#,##0"; }));
    };
    sheet(t("summary"), [t("title"), `${r.fromStr} — ${r.toStr}`], [
      [t("revenue"), s.revenue], [t("salesCount"), s.salesCount], [t("avgCheck"), s.avgCheck], [t("discount"), s.discount], [t("refunds"), s.refunds], [t("refundTotal"), s.refundTotal],
      ...(s.gross !== null ? [[t("cogs"), s.cogs], [t("gross"), s.gross], [t("margin"), s.marginPct]] : []),
    ]);
    sheet(t("byDay"), [t("date"), t("revenue"), t("sales")], rep.byDay.map((d) => [d.day, d.revenue, d.count]));
    const prof = s.gross !== null;
    sheet(t("topProducts"), [t("name"), t("qty"), t("revenue"), ...(prof ? [t("gross")] : [])], rep.topProducts.map((p) => [p.name, p.qty, p.revenue, ...(prof ? [p.gross] : [])]));
    sheet(t("byCategory"), [t("name"), t("qty"), t("revenue"), ...(prof ? [t("gross")] : [])], rep.byCategory.map((p) => [p.name, p.qty, p.revenue, ...(prof ? [p.gross] : [])]));
    sheet(t("byPayment"), [t("name"), t("sales"), t("revenue")], rep.byPayment.map((p) => [t(`pay.${p.method}`), p.count, p.total]));
    sheet(t("bySeller"), [t("name"), t("sales"), t("revenue")], rep.bySeller.map((p) => [p.name, p.count, p.total]));
    if (rep.expenses) sheet(t("expensesBy"), [t("category"), t("amount")], rep.expenses.map((e) => [t(`cats.${e.category}`), e.amount]));
    if (rep.stock) sheet(t("stock"), [t("name"), t("value")], [[t("units"), rep.stock.units], [t("lowCount"), rep.stock.lowCount], ...(rep.stock.value !== null ? [[t("stockValue"), rep.stock.value]] : [])]);
    void locale;

    const buf = await wb.xlsx.writeBuffer();
    return new Response(buf as ArrayBuffer, { status: 200, headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="report-${r.fromStr}_${r.toStr}.xlsx"`, "Cache-Control": "no-store",
    } });
  });
}
