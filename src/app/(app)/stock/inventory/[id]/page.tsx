import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge, PageHeader, linkBtn } from "@/components/ui/primitives";
import { InventoryCounter } from "@/components/stock/inventory-parts";
import { getInventory } from "@/server/stock/queries";
import { shopPage } from "@/server/rbac/shop-page";

export default async function InventoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { shopId, access } = await shopPage("stock.inventory");
  const { id } = await params;
  const [t, locale] = await Promise.all([getTranslations("stock"), getLocale()]);
  const inv = await getInventory(access, shopId, id, locale);
  if (!inv) notFound();
  return (
    <>
      <Link href="/stock/inventory" className={`${linkBtn("secondary", "sm")} mb-3`}><ArrowLeft size={16} />{t("tabInventory")}</Link>
      <PageHeader title={t("inventoryTitle")} subtitle={t("inventoryHint")} action={<Badge tone={inv.status === "OPEN" ? "warning" : "success"}>{inv.status === "OPEN" ? t("statusOpen") : t("statusClosed")}</Badge>} />
      <InventoryCounter shopId={shopId} id={inv.id} items={inv.items} readOnly={inv.status !== "OPEN"} />
    </>
  );
}
