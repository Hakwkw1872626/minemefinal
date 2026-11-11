import { requireSuperAdmin } from "@/server/auth/session";
import Link from "next/link";
import { ChevronRight, Store, Users } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge, Card, EmptyState, PageHeader, StatCard } from "@/components/ui/primitives";
import { CreateShopButton } from "@/components/admin/create-shop-button";
import { ShopStatsGrid } from "@/components/shop-stats-grid";
import { formatMoney } from "@/lib/money";
import { overviewData } from "@/server/admin/queries";

export default async function AdminOverview() {
  await requireSuperAdmin();
  const [d, t, tc, locale] = await Promise.all([overviewData(), getTranslations("admin"), getTranslations("common"), getLocale()]);
  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} action={d.totalShops > 0 ? <CreateShopButton /> : undefined} />
      {d.totalShops === 0 ? (
        <EmptyState icon={<Store size={26} />} title={t("noShops")} hint={t("noShopsHint")} action={<CreateShopButton />} />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3">
            <StatCard label={t("shopsTotal")} value={d.totalShops} icon={<Store size={20} />} hint={`${tc("active")}: ${d.activeShops} · ${tc("blocked")}: ${d.blockedShops}`} />
            <StatCard label={t("usersTotal")} value={d.users} icon={<Users size={20} />} tone="neutral" />
          </div>
          <ShopStatsGrid stats={d.total} show={["revenueToday", "salesToday", "revenueMonth", "netMonth", "expensesMonth", "stockValue"]} />
          <section>
            <h2 className="mb-3 text-lg font-bold">{t("topShops")}</h2>
            <div className="space-y-2">
              {d.top.map((s) => (
                <Link key={s.id} href={`/admin/shops/${s.id}`}>
                  <Card className="flex items-center justify-between gap-3 transition hover:border-brand/50">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{s.name}</p>
                      <p className="num text-sm text-muted">{formatMoney(s.stats.revenueMonth, locale)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={s.status === "ACTIVE" ? "success" : "danger"}>{s.status === "ACTIVE" ? tc("active") : tc("blocked")}</Badge>
                      <ChevronRight size={18} className="text-muted" />
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
