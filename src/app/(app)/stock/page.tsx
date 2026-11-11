import Link from "next/link";
import { Boxes } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge, Card, EmptyState, PageHeader, StatCard, linkBtn } from "@/components/ui/primitives";
import { SearchBox } from "@/components/search-box";
import { StockActions } from "@/components/stock/stock-actions";
import { StockTabs } from "@/components/stock/stock-tabs";
import { formatMoney } from "@/lib/money";
import { listStock } from "@/server/stock/queries";
import { shopPage } from "@/server/rbac/shop-page";

type SP = { q?: string; filter?: string; page?: string };

export default async function StockPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { shopId, access } = await shopPage("stock.view");
  const sp = await searchParams;
  const [t, locale] = await Promise.all([getTranslations("stock"), getLocale()]);
  const data = await listStock(access, shopId, { q: sp.q, filter: sp.filter, page: Number(sp.page) || 1, locale });
  const can = (p: string) => access.perms.has(p);
  const href = (patch: Record<string, string | undefined>) => { const n = new URLSearchParams(); const m = { ...sp, ...patch }; for (const [k, v] of Object.entries(m)) if (v) n.set(k, v); const s = n.toString(); return s ? `/stock?${s}` : "/stock"; };
  const chips = [{ k: undefined, l: t("filterAll") }, { k: "low", l: `${t("filterLow")} (${data.summary.low})` }, { k: "out", l: `${t("filterOut")} (${data.summary.out})` }];

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle", { count: data.summary.pieces })} />
      <StockTabs active="stock" canInventory={can("stock.inventory")} />
      <div className="mb-4 grid grid-cols-2 gap-3">
        <StatCard label={t("lowTitle")} value={data.summary.low} tone="warning" />
        <StatCard label={t("outTitle")} value={data.summary.out} tone="danger" />
        {data.summary.value !== undefined && <div className="col-span-2"><StatCard label={t("stockValue")} value={formatMoney(data.summary.value, locale)} /></div>}
      </div>
      <div className="mb-4 space-y-3">
        <SearchBox placeholder={t("searchPlaceholder")} />
        <div className="flex gap-2 overflow-x-auto pb-1">
          {chips.map((c) => <Link key={c.k ?? "all"} href={href({ filter: c.k, page: undefined })} className={`inline-flex h-9 shrink-0 items-center rounded-full border px-3.5 text-sm font-semibold ${(sp.filter ?? undefined) === c.k ? "border-brand bg-brand-soft text-brand" : "border-line text-muted"}`}>{c.l}</Link>)}
        </div>
      </div>
      {data.items.length === 0 ? (
        <EmptyState icon={<Boxes size={26} />} title={sp.q || sp.filter ? t("nothingFound") : t("empty")} hint={sp.q || sp.filter ? undefined : t("emptyHint")} />
      ) : (
        <div className="space-y-2">
          {data.items.map((v) => (
            <Card key={v.id} className="flex items-center gap-2 p-3">
              <div className="min-w-0 flex-1">
                <Link href={`/products/${v.productId}`} className="block truncate font-semibold hover:text-brand">{v.name}</Link>
                <p className="truncate text-xs text-muted">{v.color} · {v.size}{v.value !== undefined ? ` · ${formatMoney(v.value, locale)}` : ""}</p>
              </div>
              <Badge tone={v.status === "out" ? "danger" : v.status === "low" ? "warning" : "neutral"}><span className="num">{v.quantity}</span></Badge>
              <StockActions shopId={shopId} variantId={v.id} label={`${v.name} · ${v.color} · ${v.size}`}
                canReceive={can("stock.adjust") && can("products.view_cost")} canAdjust={can("stock.adjust")} canWriteOff={can("stock.writeoff")} />
            </Card>
          ))}
        </div>
      )}
      {data.pages > 1 && (
        <nav className="mt-5 flex items-center justify-between gap-3">
          {data.page > 1 ? <Link href={href({ page: String(data.page - 1) })} className={linkBtn("secondary", "sm")}>{t("prev")}</Link> : <span />}
          <span className="text-sm text-muted">{t("pageOf", { page: data.page, pages: data.pages })}</span>
          {data.page < data.pages ? <Link href={href({ page: String(data.page + 1) })} className={linkBtn("secondary", "sm")}>{t("next")}</Link> : <span />}
        </nav>
      )}
    </>
  );
}
