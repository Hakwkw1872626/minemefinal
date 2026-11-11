import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ImageOff } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge, Card } from "@/components/ui/primitives";
import { AddVariantsButton, DeleteProductButton, EditProductButton, VariantActions } from "@/components/catalog/product-actions";
import { formatMoney } from "@/lib/money";
import { getProduct, getRefs } from "@/server/catalog/queries";
import { localizeRefs } from "@/server/catalog/localize";
import { shopPage } from "@/server/rbac/shop-page";

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { shopId, access } = await shopPage("products.view");
  const [p, refsRaw, locale, t, tc, tgd, tag] = await Promise.all([
    getProduct(access, shopId, id), getRefs(access, shopId), getLocale(),
    getTranslations("catalog"), getTranslations("common"), getTranslations("catalog.gender"), getTranslations("catalog.age"),
  ]);
  if (!p) notFound();
  const refs = localizeRefs(refsRaw, locale), uz = locale === "uz";
  const canEdit = access.perms.has("products.edit"), canDelete = access.perms.has("products.delete");
  const catLabel = uz && p.category.nameUz ? p.category.nameUz : p.category.name;
  const sz = (v: (typeof p.variants)[number]) => (uz && v.size.labelUz ? v.size.labelUz : v.size.label);
  const cl = (v: (typeof p.variants)[number]) => (uz && v.color.nameUz ? v.color.nameUz : v.color.name);
  const groups = new Map<string, typeof p.variants>();
  p.variants.forEach((v) => groups.set(v.colorId, [...(groups.get(v.colorId) ?? []), v]));
  const totalQty = p.variants.reduce((s, v) => s + v.quantity, 0);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/products" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-fg"><ArrowLeft size={16} />{tc("back")}</Link>
      <Card className="space-y-4">
        <div className="flex gap-4">
          <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-surface-2 text-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {p.photoUrl ? <img src={p.photoUrl} alt="" className="h-full w-full object-cover" /> : <ImageOff size={28} />}
          </div>
          <div className="min-w-0 space-y-1.5">
            <h1 className="break-words text-xl font-bold leading-tight">{p.name}</h1>
            <p className="num text-sm text-muted">{p.sku}{p.brand ? ` · ${p.brand}` : ""}</p>
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="brand">{catLabel}</Badge><Badge>{tgd(p.gender)}</Badge>{p.ageGroup && <Badge>{tag(p.ageGroup)}</Badge>}
              <Badge tone={totalQty === 0 ? "danger" : "success"}>{t("pieces", { count: totalQty })}</Badge>
            </div>
          </div>
        </div>
        {p.description && <p className="text-sm text-muted">{p.description}</p>}
        {(canEdit || canDelete) && (
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            {canEdit && <AddVariantsButton shopId={shopId} productId={p.id} refs={refs} canCost={p.canCost} existing={p.variants.map((v) => `${v.sizeId}:${v.colorId}`)} />}
            {canEdit && <EditProductButton shopId={shopId} productId={p.id} categories={refs.categories}
              initial={{ name: p.name, categoryId: p.categoryId, sku: p.sku, brand: p.brand ?? "", gender: p.gender, ageGroup: p.ageGroup ?? "", description: p.description ?? "", photoUrl: p.photoUrl }} />}
            {canDelete && <DeleteProductButton shopId={shopId} productId={p.id} name={p.name} />}
          </div>
        )}
      </Card>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">{t("variants")}</h2>
        {[...groups.values()].map((list) => (
          <Card key={list[0].colorId} pad={false} className="overflow-hidden">
            <div className="flex items-center gap-2 bg-surface-2 px-4 py-2.5 text-sm font-bold">
              <span className="h-3.5 w-3.5 rounded-full border border-black/15" style={{ background: list[0].color.hex ?? "#ccc" }} />{cl(list[0])}
            </div>
            <div className="divide-y divide-line">
              {list.map((v) => {
                const low = v.quantity > 0 && v.quantity <= (v.lowStockAt ?? p.lowStockThreshold);
                const avg: number | null = "avgCost" in v ? (v.avgCost ?? null) : null;
                return (
                  <div key={v.id} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span className="text-lg font-bold">{sz(v)}</span>
                        <span className="num rounded-lg bg-surface-2 px-2 py-0.5 text-sm font-semibold">{t("pieces", { count: v.quantity })}</span>
                        {v.quantity === 0 ? <Badge tone="danger">{t("outShort")}</Badge> : low ? <Badge tone="warning">{t("lowShort")}</Badge> : null}
                      </div>
                      <VariantActions shopId={shopId} productId={p.id} canEdit={canEdit} canDelete={canDelete}
                        variant={{ id: v.id, label: `${cl(v)} · ${sz(v)}`, salePrice: v.salePrice, lowStockAt: v.lowStockAt }} />
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-3">
                      <div><p className="text-xs text-muted">{t("price")}</p><p className="num text-sm font-semibold">{formatMoney(v.salePrice, locale)}</p></div>
                      {avg !== null && <div><p className="text-xs text-muted">{t("avgCost")}</p><p className="num text-sm font-semibold">{formatMoney(avg, locale)}</p></div>}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        ))}
      </section>
    </div>
  );
}
