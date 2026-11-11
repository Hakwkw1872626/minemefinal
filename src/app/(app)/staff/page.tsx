import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/primitives";
import { StaffManager } from "@/components/staff/staff-manager";
import { requireShopAccess } from "@/server/rbac/access";
import { requireSession } from "@/server/auth/session";

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const s = await requireSession();
  if (s.isSuperAdmin) redirect("/admin/shops");
  const m = s.memberships[0];
  const { access } = await requireShopAccess(m.shopId, "staff.view");
  const [{ tab }, t] = await Promise.all([searchParams, getTranslations("staff")]);
  return (
    <>
      <PageHeader title={t("title")} subtitle={m.shop.name} />
      <StaffManager shopId={m.shopId} access={access} tab={tab} basePath="/staff" />
    </>
  );
}
