import { requireSuperAdmin } from "@/server/auth/session";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin, Phone } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/primitives";
import { EditShopButton } from "@/components/admin/edit-shop-button";
import { ShopStatusButton } from "@/components/admin/status-buttons";
import { StaffManager } from "@/components/staff/staff-manager";
import { requireShopAccess } from "@/server/rbac/access";
import { ShopStatsGrid } from "@/components/shop-stats-grid";
import { getShopDetail } from "@/server/admin/queries";

export default async function ShopDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  await requireSuperAdmin();
  const [{ id }, { tab }] = await Promise.all([params, searchParams]);
  const data = await getShopDetail(id);
  if (!data) notFound();
  const { shop, stats } = data;
  const { access } = await requireShopAccess(shop.id, "staff.view");
  const [t, tc] = await Promise.all([getTranslations("shops"), getTranslations("common")]);
  return (
    <div className="space-y-6">
      <Link href="/admin/shops" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-fg"><ArrowLeft size={16} />{tc("back")}</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold tracking-tight">{shop.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
            <Badge tone={shop.status === "ACTIVE" ? "success" : "danger"}>{shop.status === "ACTIVE" ? tc("active") : tc("blocked")}</Badge>
            {shop.phone && <span className="inline-flex items-center gap-1.5"><Phone size={14} />{shop.phone}</span>}
            {shop.address && <span className="inline-flex items-center gap-1.5"><MapPin size={14} />{shop.address}</span>}
          </div>
        </div>
        <div className="flex gap-2">
          <EditShopButton shop={{ id: shop.id, name: shop.name, address: shop.address, phone: shop.phone, lowStockThreshold: shop.lowStockThreshold }} />
          <ShopStatusButton shopId={shop.id} name={shop.name} status={shop.status} />
        </div>
      </div>

      <ShopStatsGrid stats={stats} show={["revenueToday", "salesToday", "revenueMonth", "grossMonth", "expensesMonth", "netMonth", "stockValue"]} />

      <section className="space-y-3">
        <h2 className="text-lg font-bold">{t("team")}</h2>
        <StaffManager shopId={shop.id} access={access} tab={tab} basePath={`/admin/shops/${shop.id}`} />
      </section>
    </div>
  );
}
