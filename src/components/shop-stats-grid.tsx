import { Banknote, Package, Receipt, ShoppingBag, TrendingUp, Wallet } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { StatCard } from "@/components/ui/primitives";
import { formatMoney } from "@/lib/money";
import type { ShopStats } from "@/server/stats";

export type StatKey = "revenueToday" | "salesToday" | "revenueMonth" | "grossMonth" | "expensesMonth" | "netMonth" | "stockValue";

/** Одна и та же сетка показателей для Super Admin и для магазина (одинаковый вид везде). */
export async function ShopStatsGrid({ stats, show }: { stats: ShopStats; show: StatKey[] }) {
  const [t, locale] = await Promise.all([getTranslations("stats"), getLocale()]);
  const m = (v: number) => formatMoney(v, locale);
  const defs: Record<StatKey, { value: string; icon: React.ReactNode; tone: "brand" | "success" | "warning" | "neutral" }> = {
    revenueToday: { value: m(stats.revenueToday), icon: <Banknote size={20} />, tone: "brand" },
    salesToday: { value: String(stats.salesToday), icon: <ShoppingBag size={20} />, tone: "neutral" },
    revenueMonth: { value: m(stats.revenueMonth), icon: <Receipt size={20} />, tone: "brand" },
    grossMonth: { value: m(stats.grossMonth), icon: <TrendingUp size={20} />, tone: "success" },
    expensesMonth: { value: m(stats.expensesMonth), icon: <Wallet size={20} />, tone: "warning" },
    netMonth: { value: m(stats.netMonth), icon: <TrendingUp size={20} />, tone: stats.netMonth < 0 ? "warning" : "success" },
    stockValue: { value: m(stats.stockValue), icon: <Package size={20} />, tone: "neutral" },
  };
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      {show.map((k) => <StatCard key={k} label={t(k)} value={defs[k].value} icon={defs[k].icon} tone={defs[k].tone} />)}
    </div>
  );
}
