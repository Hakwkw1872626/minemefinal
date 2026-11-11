import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Card, PageHeader, linkBtn } from "@/components/ui/primitives";
import { formatMoney } from "@/lib/money";
import { PERIODS, periodRange, type Period } from "@/lib/time";
import { profitReport } from "@/server/profit/service";
import { shopPage } from "@/server/rbac/shop-page";

export default async function ProfitPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const { shopId, access } = await shopPage("reports.view_profit");
  const sp = await searchParams;
  const period: Period = PERIODS.includes(sp.period as Period) ? (sp.period as Period) : "month";
  const [t, locale] = await Promise.all([getTranslations("profit"), getLocale()]);
  const { from, to } = periodRange(period);
  const { summary: s, byDay, byProduct } = await profitReport(access, shopId, from, to);
  const m = (v: number) => formatMoney(v, locale);
  const rows: [string, number, boolean?][] = [
    [t("revenue"), s.revenue], [t("cogs"), -s.cogs], [t("gross"), s.gross, true],
    [t("writeOff"), -s.writeOff], [t("expenses"), -s.expenses], [t("net"), s.net, true],
  ];
  return (
    <>
      <PageHeader title={t("title")} subtitle={`${t("margin")}: ${s.marginPct}% · ${t("salesCount")}: ${s.salesCount}`} />
      <div className="mb-4 flex flex-wrap gap-2">
        {PERIODS.map((p) => <Link key={p} href={`/profit?period=${p}`} className={linkBtn(p === period ? "primary" : "secondary", "sm")}>{t(`periods.${p}`)}</Link>)}
      </div>
      <Card className="mb-4 divide-y divide-line p-0">
        {rows.map(([label, v, bold]) => (
          <div key={label} className={`flex items-center justify-between gap-3 px-4 py-3 ${bold ? "font-bold" : ""}`}>
            <span>{label}</span><span className={`num ${v < 0 && bold ? "text-danger" : ""}`}>{m(v)}</span>
          </div>
        ))}
      </Card>
      {s.discount > 0 && <p className="mb-4 text-sm text-muted">{t("discountNote", { sum: m(s.discount) })}</p>}
      <h2 className="mb-2 font-semibold">{t("byProduct")}</h2>
      <div className="mb-6 space-y-2">
        {byProduct.length === 0 ? <p className="text-sm text-muted">{t("empty")}</p> : byProduct.map((p) => (
          <Card key={p.productId} className="flex items-center gap-3 p-3">
            <div className="min-w-0 flex-1"><p className="truncate font-medium">{p.name}</p><p className="text-xs text-muted">{p.qty} {t("pcs")} · {m(p.revenue)}</p></div>
            <span className="num font-bold">{m(p.gross)}</span>
          </Card>
        ))}
      </div>
      <h2 className="mb-2 font-semibold">{t("byDay")}</h2>
      <div className="space-y-2">
        {byDay.map((d) => (
          <Card key={d.day} className="flex items-center gap-3 p-3">
            <div className="min-w-0 flex-1"><p className="font-medium">{d.day}</p><p className="text-xs text-muted">{t("revenue")}: {m(d.revenue)}</p></div>
            <span className={`num font-bold ${d.net < 0 ? "text-danger" : ""}`}>{m(d.net)}</span>
          </Card>
        ))}
      </div>
    </>
  );
}
