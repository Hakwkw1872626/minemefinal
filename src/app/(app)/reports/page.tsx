import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Card, EmptyState, PageHeader, StatCard, linkBtn, Button, Input } from "@/components/ui/primitives";
import { ColumnChart, Donut, RankBars, shortMoney } from "@/components/reports/charts";
import { PrintButton } from "@/components/reports/print-button";
import { formatMoney } from "@/lib/money";
import { PERIODS } from "@/lib/time";
import { parseRange, salesReport } from "@/server/reports/service";
import { shopPage } from "@/server/rbac/shop-page";
import { Banknote, Download, Receipt, TrendingUp, Wallet } from "lucide-react";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string }> }) {
  const { shopId, access } = await shopPage("reports.view");
  const sp = await searchParams;
  const r = parseRange(sp);
  const [t, locale] = await Promise.all([getTranslations("reports"), getLocale()]);
  const rep = await salesReport(access, shopId, r.from, r.to);
  const m = (v: number) => formatMoney(v, locale);
  const s = rep.summary;
  const canExport = access.perms.has("reports.export");
  const qs = r.period === "custom" ? `from=${r.fromStr}&to=${r.toStr}` : `period=${r.period}`;
  const uz = locale === "uz";
  const rows: [string, string][] = [
    [t("revenue"), m(s.revenue)], [t("salesCount"), String(s.salesCount)], [t("avgCheck"), m(s.avgCheck)],
    [t("discount"), m(s.discount)], [t("refunds"), `${s.refunds} · ${m(s.refundTotal)}`],
    ...(s.gross !== null ? [[t("cogs"), m(s.cogs ?? 0)], [t("gross"), `${m(s.gross)} (${s.marginPct}%)`]] as [string, string][] : []),
  ];
  const sh = (v: number) => shortMoney(v, locale);
  const Block = ({ title, children }: { title: string; children: React.ReactNode }) => <Card className="mb-4 break-inside-avoid"><h2 className="mb-3 font-semibold">{title}</h2>{children}</Card>;
  const List = ({ title, items }: { title: string; items: { key: string; name: string; sub: string; value: string }[] }) => (
    <section className="mb-6 break-inside-avoid">
      <h2 className="mb-2 font-semibold">{title}</h2>
      {items.length === 0 ? <p className="text-sm text-muted">{t("empty")}</p> : (
        <div className="space-y-2">{items.map((i) => (
          <Card key={i.key} className="flex items-center gap-3 p-3">
            <div className="min-w-0 flex-1"><p className="truncate font-medium">{i.name}</p><p className="text-xs text-muted">{i.sub}</p></div>
            <span className="num font-bold">{i.value}</span>
          </Card>))}
        </div>)}
    </section>
  );
  return (
    <>
      <PageHeader title={t("title")} subtitle={`${r.fromStr} — ${r.toStr}`} action={<div className="flex gap-2 print:hidden">
        <PrintButton label={t("pdf")} />
        {canExport && <a className={linkBtn("secondary", "sm")} href={`/api/shops/${shopId}/reports/export?${qs}`}><Download size={16} />{t("excel")}</a>}
      </div>} />
      <div className="mb-3 flex flex-wrap gap-2 print:hidden">
        {PERIODS.map((p) => <Link key={p} href={`/reports?period=${p}`} className={linkBtn(p === r.period ? "primary" : "secondary", "sm")}>{t(`periods.${p}`)}</Link>)}
      </div>
      <form className="mb-4 flex flex-wrap items-end gap-2 print:hidden" action="/reports">
        <label className="text-xs text-muted">{t("from")}<Input type="date" name="from" defaultValue={r.fromStr} required /></label>
        <label className="text-xs text-muted">{t("to")}<Input type="date" name="to" defaultValue={r.toStr} required /></label>
        <Button type="submit" variant={r.period === "custom" ? "primary" : "secondary"}>{t("apply")}</Button>
      </form>
      {s.salesCount === 0 && !rep.expenses?.length ? <EmptyState title={t("empty")} /> : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard icon={<Banknote size={18} />} label={t("revenue")} value={m(s.revenue)} />
            <StatCard icon={<Receipt size={18} />} tone="neutral" label={t("salesCount")} value={s.salesCount} hint={`${t("avgCheck")}: ${m(s.avgCheck)}`} />
            {s.gross !== null && <StatCard icon={<TrendingUp size={18} />} tone="success" label={t("gross")} value={m(s.gross)} hint={`${t("margin")}: ${s.marginPct}%`} />}
            {rep.expenses && <StatCard icon={<Wallet size={18} />} tone="warning" label={t("expensesTotal")} value={m(rep.expenses.reduce((x, e) => x + e.amount, 0))} />}
          </div>
          {rep.byDay.length > 0 && <Block title={t("byDay")}><ColumnChart data={rep.byDay.map((d) => ({ label: d.day, value: d.revenue }))} format={m} short={sh} bestLabel={t("bestDay")} /></Block>}
          {rep.byPayment.length > 0 && <Block title={t("byPayment")}><Donut totalLabel={t("revenue")} format={m} items={rep.byPayment.map((p) => ({ name: t(`pay.${p.method}`), value: p.total, sub: `${p.count} ${t("sales")}` }))} /></Block>}
          {rep.topProducts.length > 0 && <Block title={t("topProducts")}><RankBars format={m} items={rep.topProducts.map((p) => ({ name: p.name, value: p.gross ?? p.revenue, sub: `${p.qty} ${t("pcs")} · ${t("revenue")} ${m(p.revenue)}` }))} /></Block>}
          {rep.byCategory.length > 0 && <Block title={t("byCategory")}><Donut totalLabel={t("revenue")} format={m} items={rep.byCategory.map((c) => ({ name: c.name, value: c.revenue, sub: `${c.qty} ${t("pcs")}` }))} /></Block>}
          {rep.bySeller.length > 1 && <Block title={t("bySeller")}><RankBars format={m} items={rep.bySeller.map((p) => ({ name: p.name, value: p.total, sub: `${p.count} ${t("sales")}` }))} /></Block>}
          {rep.expenses && rep.expenses.length > 0 && <Block title={t("expensesBy")}><Donut totalLabel={t("expensesBy")} format={m} items={rep.expenses.map((e) => ({ name: t(`cats.${e.category}`), value: e.amount }))} /></Block>}
          <Card className="mb-4 divide-y divide-line p-0">
            {rows.slice(3).map(([k, v]) => <div key={k} className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><span className="text-muted">{k}</span><span className="num font-medium">{v}</span></div>)}
          </Card>
        </>
      )}
      {rep.stock && (
        <section className="mb-6 break-inside-avoid">
          <h2 className="mb-2 font-semibold">{t("stock")}</h2>
          <Card className="mb-2 divide-y divide-line p-0">
            <div className="flex justify-between px-4 py-3"><span>{t("units")}</span><span className="num">{rep.stock.units}</span></div>
            {rep.stock.value !== null && <div className="flex justify-between px-4 py-3"><span>{t("stockValue")}</span><span className="num">{m(rep.stock.value)}</span></div>}
            <div className="flex justify-between px-4 py-3"><span>{t("lowCount")}</span><span className="num">{rep.stock.lowCount}</span></div>
          </Card>
          {rep.stock.low.map((l, i) => (
            <p key={i} className="px-1 text-sm text-muted">{l.name} · {uz && l.sizeUz ? l.sizeUz : l.size} · {uz && l.colorUz ? l.colorUz : l.color} — <b className={l.qty === 0 ? "text-danger" : ""}>{l.qty}</b></p>
          ))}
        </section>
      )}
    </>
  );
}
