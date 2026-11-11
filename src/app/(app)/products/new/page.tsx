import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/primitives";
import { ProductForm } from "@/components/catalog/product-form";
import { getRefs } from "@/server/catalog/queries";
import { localizeRefs } from "@/server/catalog/localize";
import { shopPage } from "@/server/rbac/shop-page";

export default async function NewProductPage() {
  const { shopId, access } = await shopPage("products.create");
  const [refs, locale, t, tc] = await Promise.all([getRefs(access, shopId), getLocale(), getTranslations("catalog"), getTranslations("common")]);
  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/products" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-fg"><ArrowLeft size={16} />{tc("back")}</Link>
      <PageHeader title={t("new")} />
      <ProductForm shopId={shopId} refs={localizeRefs(refs, locale)} canCost={access.perms.has("products.view_cost")} />
    </div>
  );
}
