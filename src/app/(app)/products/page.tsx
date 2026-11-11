import Link from "next/link";
import { BookOpen, ImageOff, Plus, Shirt } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge, Card, EmptyState, PageHeader, linkBtn } from "@/components/ui/primitives";
import { ProductFilters } from "@/components/catalog/product-filters";
import { Thumb } from "@/components/catalog/thumb";
import { SearchBox } from "@/components/search-box";
import { formatMoney } from "@/lib/money";
import { listProducts, getRefs } from "@/server/catalog/queries";
import { localizeRefs } from "@/server/catalog/localize";
import { shopPage } from "@/server/rbac/shop-page";

type SP = { q?: string; category?: string; gender?: string; page?: string };

export default async function ProductsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { shopId, access } = await shopPage("products.view");
  const sp = await searchParams;
  const [data, refs, t, tg, locale] = await Promise.all([
    listProducts(access, shopId, { q: sp.q, categoryId: sp.category, gender: sp.gender, page: Number(sp.page) || 1 }),
    getRefs(access, shopId), getTranslations("catalog"), getTranslations("catalog.gender"), getLocale(),
  ]);
  const lr = localizeRefs(refs, locale);
  const canCreate = access.perms.has("products.create"), canDict = access.perms.has("products.edit");
  const filtered = !!(sp.q || sp.category || sp.gender);
  const href = (page: number) => { const n = new URLSearchParams(sp as Record<string, string>); n.set("page", String(page)); return `/products?${n}`; };

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("total", { count: data.total })}
        action={<div className="flex flex-wrap gap-2">
          {canDict && <Link href="/settings/catalog" className={linkBtn("secondary")}><BookOpen size={18} />{t("dictionaries")}</Link>}
          {canCreate && <Link href="/products/new" className={linkBtn()}><Plus size={18} />{t("add")}</Link>}
        </div>} />
      <div className="mb-4 space-y-3"><SearchBox placeholder={t("searchPlaceholder")} /><ProductFilters categories={lr.categories} /></div>

      {data.items.length === 0 ? (
        <EmptyState icon={<Shirt size={26} />} title={filtered ? t("nothingFound") : t("empty")} hint={filtered ? undefined : t("emptyHint")}
          action={!filtered && canCreate ? <Link href="/products/new" className={linkBtn()}><Plus size={18} />{t("add")}</Link> : undefined} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {data.items.map((p) => {
            const cat = locale === "uz" && p.category.nameUz ? p.category.nameUz : p.category.name;
            return (
              <Link key={p.id} href={`/products/${p.id}`} className="block">
                <Card className="flex gap-3 p-3 transition hover:border-brand/50">
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface-2 text-muted">
                    {p.photoUrl ? <Thumb src={p.photoUrl} /> : <ImageOff size={22} />}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="truncate font-bold">{p.name}</p>
                    <p className="truncate text-xs text-muted">{p.sku} · {cat} · {tg(p.gender)}</p>
                    <p className="num text-sm font-semibold">{p.minPrice === p.maxPrice ? formatMoney(p.minPrice, locale) : `${formatMoney(p.minPrice, locale)} – ${formatMoney(p.maxPrice, locale)}`}</p>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone={p.totalQty === 0 ? "danger" : "neutral"}>{p.totalQty === 0 ? t("outOfStock") : t("pieces", { count: p.totalQty })}</Badge>
                      {p.lowVariants > 0 && <Badge tone="warning">{t("lowStock", { count: p.lowVariants })}</Badge>}
                      <Badge>{t("variantsCount", { count: p.variants })}</Badge>
                    </div>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}

      {data.pages > 1 && (
        <nav className="mt-5 flex items-center justify-between gap-3">
          {data.page > 1 ? <Link href={href(data.page - 1)} className={linkBtn("secondary", "sm")}>{t("prev")}</Link> : <span />}
          <span className="text-sm text-muted">{t("pageOf", { page: data.page, pages: data.pages })}</span>
          {data.page < data.pages ? <Link href={href(data.page + 1)} className={linkBtn("secondary", "sm")}>{t("next")}</Link> : <span />}
        </nav>
      )}
    </>
  );
}
