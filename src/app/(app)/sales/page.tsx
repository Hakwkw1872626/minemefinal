import Link from "next/link";
import { Receipt } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge, Card, EmptyState, PageHeader, linkBtn } from "@/components/ui/primitives";
import { SearchBox } from "@/components/search-box";
import { formatMoney } from "@/lib/money";
import { listSales } from "@/server/sales/queries";
import { shopPage } from "@/server/rbac/shop-page";

export default async function SalesPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const { shopId, access } = await shopPage("sales.view");
  const sp = await searchParams;
  const [t, locale] = await Promise.all([getTranslations("sales"), getLocale()]);
  const data = await listSales(access, shopId, { q: sp.q, page: Number(sp.page) || 1 });
  const href = (p: number) => `/sales?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), page: String(p) })}`;
  const fmt = new Intl.DateTimeFormat(locale === "uz" ? "uz-UZ" : "ru-RU", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Tashkent" });
  return (
    <>
      <PageHeader title={t("title")} action={access.perms.has("sales.create") ? <Link href="/pos" className={linkBtn("primary", "sm")}>{t("newSale")}</Link> : undefined} />
      <div className="mb-4"><SearchBox placeholder={t("searchPlaceholder")} /></div>
      {data.items.length === 0 ? <EmptyState icon={<Receipt size={26} />} title={t("empty")} /> : (
        <div className="space-y-2">
          {data.items.map((s) => (
            <Link key={s.id} href={`/sales/${s.id}`}>
              <Card className="flex items-center gap-3 p-3">
                <div className="min-w-0 flex-1"><p className="font-semibold">№ {s.number}</p><p className="truncate text-xs text-muted">{fmt.format(new Date(s.createdAt))} · {s.seller} · {t(`methods.${s.method}`)}</p></div>
                {s.status !== "COMPLETED" && <Badge tone={s.status === "RETURNED" ? "danger" : "warning"}>{t(`status.${s.status}`)}</Badge>}
                <span className="num font-bold">{formatMoney(s.total, locale)}</span>
              </Card>
            </Link>
          ))}
        </div>
      )}
      {data.pages > 1 && (
        <nav className="mt-5 flex items-center justify-between gap-3">
          {data.page > 1 ? <Link href={href(data.page - 1)} className={linkBtn("secondary", "sm")}>{t("prev")}</Link> : <span />}
          <span className="text-sm text-muted">{data.page} / {data.pages}</span>
          {data.page < data.pages ? <Link href={href(data.page + 1)} className={linkBtn("secondary", "sm")}>{t("next")}</Link> : <span />}
        </nav>
      )}
    </>
  );
}
