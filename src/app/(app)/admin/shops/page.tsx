import { requireSuperAdmin } from "@/server/auth/session";
import Link from "next/link";
import { ChevronRight, Store, User } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { CreateShopButton } from "@/components/admin/create-shop-button";
import { SearchBox } from "@/components/search-box";
import { formatMoney } from "@/lib/money";
import { listShops } from "@/server/admin/queries";

export default async function ShopsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireSuperAdmin();
  const { q } = await searchParams;
  const [shops, t, tc, ts, locale] = await Promise.all([listShops(q), getTranslations("shops"), getTranslations("common"), getTranslations("stats"), getLocale()]);
  return (
    <>
      <PageHeader title={t("title")} action={<CreateShopButton />} />
      <div className="mb-4"><SearchBox placeholder={t("searchPlaceholder")} /></div>
      {shops.length === 0 ? (
        q ? <EmptyState icon={<Store size={26} />} title={tc("nothingFound")} />
          : <EmptyState icon={<Store size={26} />} title={t("empty")} hint={t("emptyHint")} action={<CreateShopButton />} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {shops.map((s) => (
            <Link key={s.id} href={`/admin/shops/${s.id}`} className="block">
              <Card className="h-full space-y-4 transition hover:border-brand/50">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-base font-bold">{s.name}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-muted"><User size={14} />{s.owner.fullName}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge tone={s.status === "ACTIVE" ? "success" : "danger"}>{s.status === "ACTIVE" ? tc("active") : tc("blocked")}</Badge>
                    <ChevronRight size={18} className="text-muted" />
                  </div>
                </div>
                <dl className="grid grid-cols-3 gap-2 rounded-xl bg-surface-2 p-3 text-sm">
                  <div className="col-span-2 min-w-0"><dt className="text-xs text-muted">{ts("revenueToday")}</dt><dd className="num truncate font-bold">{formatMoney(s.stats.revenueToday, locale)}</dd></div>
                  <div><dt className="text-xs text-muted">{tc("staff")}</dt><dd className="num font-bold">{s._count.members}</dd></div>
                </dl>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
