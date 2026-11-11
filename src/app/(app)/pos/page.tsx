import { ShoppingBag } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { EmptyState, PageHeader } from "@/components/ui/primitives";
import { PosClient } from "@/components/pos/pos-client";
import { posCatalog } from "@/server/sales/queries";
import { shopPage } from "@/server/rbac/shop-page";

export default async function PosPage() {
  const { shopId, access } = await shopPage("sales.create");
  const [t, locale] = await Promise.all([getTranslations("pos"), getLocale()]);
  const variants = await posCatalog(access, shopId, locale);
  return (
    <>
      <PageHeader title={t("title")} />
      {variants.length === 0
        ? <EmptyState icon={<ShoppingBag size={26} />} title={t("empty")} hint={t("emptyHint")} />
        : <PosClient shopId={shopId} variants={variants} canDiscount={access.perms.has("sales.discount")} />}
    </>
  );
}
