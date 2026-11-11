import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/primitives";
import { ShopStatsGrid, type StatKey } from "@/components/shop-stats-grid";
import { can } from "@/server/rbac/can";
import { requireSession } from "@/server/auth/session";
import { shopStatsMap } from "@/server/stats";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getLocale } from "next-intl/server";
import { Card, linkBtn } from "@/components/ui/primitives";
import { ColumnChart, shortMoney } from "@/components/reports/charts";
import { formatMoney } from "@/lib/money";
import { periodRange } from "@/lib/time";
import { accessFor } from "@/server/rbac/access";
import { dailyRevenue, lowStock } from "@/server/reports/service";

export default async function DashboardPage() {
  const s = await requireSession();
  if (s.isSuperAdmin) redirect("/admin");
  const m = s.memberships[0];
  const [t, tc] = await Promise.all([getTranslations("dashboard"), getTranslations("common")]);
  // Показатели прибыли и себестоимости видны только при соответствующих правах (проверка на сервере).
  const show: StatKey[] = [];
  if (can(s, m.shopId, "sales.view")) show.push("revenueToday", "salesToday");
  if (can(s, m.shopId, "reports.view_profit")) show.push("netMonth");
  if (can(s, m.shopId, "expenses.view")) show.push("expensesMonth");
  if (can(s, m.shopId, "products.view_cost")) show.push("stockValue");
  const access = accessFor(s, m.shopId)!;
  const locale = await getLocale();
  const wr = periodRange("week");
  // Три независимых блока грузятся одновременно (раньше шли друг за другом).
  const [statsAll, week, low] = await Promise.all([
    shopStatsMap([m.shopId]),
    access.perms.has("reports.view") ? dailyRevenue(access, m.shopId, wr.from, wr.to) : null,
    access.perms.has("stock.view") ? lowStock(m.shopId, 5) : null,
  ]);
  const stats = statsAll.get(m.shopId)!;
  const uz = locale === "uz";
  return (
    <>
      <PageHeader title={tc("welcome", { name: s.fullName })} subtitle={`${m.shop.name} · ${t("title")}`} />
      {show.length > 0 && <ShopStatsGrid stats={stats} show={show} />}
      {week && week.length > 0 && (
        <Card className="mt-4 break-inside-avoid">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">{t("last7")}</h2><Link href="/reports" className={linkBtn("secondary", "sm")}>{t("allReports")}</Link></div>
          <ColumnChart data={week.map((d) => ({ label: d.day, value: d.revenue }))} format={(v) => formatMoney(v, locale)} short={(v) => shortMoney(v, locale)} bestLabel={t("bestDay")} />
        </Card>
      )}
      {low && low.count > 0 && (
        <Card className="mt-4">
          <div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">{t("lowStock")} · {low.count}</h2><Link href="/stock" className={linkBtn("secondary", "sm")}>{t("toStock")}</Link></div>
          {low.items.map((l, i) => <p key={i} className="text-sm text-muted">{l.name} · {uz && l.sizeUz ? l.sizeUz : l.size} · {uz && l.colorUz ? l.colorUz : l.color} — <b className={l.qty === 0 ? "text-danger" : ""}>{l.qty}</b></p>)}
        </Card>
      )}
    </>
  );
}
