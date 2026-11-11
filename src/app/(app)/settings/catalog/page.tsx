import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/primitives";
import { Tabs } from "@/components/ui/tabs";
import { DictManager } from "@/components/catalog/dict-manager";
import { getRefs } from "@/server/catalog/queries";
import { shopPage } from "@/server/rbac/shop-page";

export default async function CatalogSettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { shopId, access } = await shopPage("products.edit");
  const [{ tab }, refs, t, tc] = await Promise.all([searchParams, getRefs(access, shopId), getTranslations("catalog"), getTranslations("common")]);
  const kind = tab === "sizes" || tab === "colors" ? tab : "categories";
  const items = kind === "categories" ? refs.categories.map((c) => ({ id: c.id, name: c.name, nameUz: c.nameUz }))
    : kind === "sizes" ? refs.sizes.map((s) => ({ id: s.id, name: s.label, nameUz: s.labelUz, sizeGroup: s.sizeGroup }))
    : refs.colors.map((c) => ({ id: c.id, name: c.name, nameUz: c.nameUz, hex: c.hex }));
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/products" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-fg"><ArrowLeft size={16} />{tc("back")}</Link>
      <PageHeader title={t("dictTitle")} />
      <Tabs items={[
        { href: "/settings/catalog", label: t("tabCategories"), active: kind === "categories" },
        { href: "/settings/catalog?tab=sizes", label: t("tabSizes"), active: kind === "sizes" },
        { href: "/settings/catalog?tab=colors", label: t("tabColors"), active: kind === "colors" },
      ]} />
      <DictManager key={kind} shopId={shopId} kind={kind} items={items} />
    </div>
  );
}
