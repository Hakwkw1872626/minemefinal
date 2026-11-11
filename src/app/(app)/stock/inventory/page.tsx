import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { StartInventoryButton } from "@/components/stock/inventory-parts";
import { StockTabs } from "@/components/stock/stock-tabs";
import { listInventories } from "@/server/stock/queries";
import { shopPage } from "@/server/rbac/shop-page";

export default async function InventoryListPage() {
  const { shopId, access } = await shopPage("stock.inventory");
  const [t, locale, list] = await Promise.all([getTranslations("stock"), getLocale(), listInventories(access, shopId)]);
  const fmt = new Intl.DateTimeFormat(locale === "uz" ? "uz-UZ" : "ru-RU", { dateStyle: "medium", timeZone: "Asia/Tashkent" });
  const hasOpen = list.some((i) => i.status === "OPEN");
  return (
    <>
      <PageHeader title={t("title")} subtitle={t("inventoryHint")} action={hasOpen ? undefined : <StartInventoryButton shopId={shopId} />} />
      <StockTabs active="inventory" canInventory />
      {list.length === 0 ? <EmptyState icon={<ClipboardList size={26} />} title={t("inventoryEmpty")} hint={t("inventoryEmptyHint")} /> : (
        <div className="space-y-2">
          {list.map((i) => (
            <Link key={i.id} href={`/stock/inventory/${i.id}`} className="block">
              <Card className="flex items-center gap-3 p-3 transition hover:border-brand/50">
                <div className="min-w-0 flex-1"><p className="font-semibold">{fmt.format(new Date(i.createdAt))}</p><p className="text-xs text-muted">{t("countedOf", { counted: i.counted, total: i.total })}</p></div>
                <Badge tone={i.status === "OPEN" ? "warning" : "success"}>{i.status === "OPEN" ? t("statusOpen") : t("statusClosed")}</Badge>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
