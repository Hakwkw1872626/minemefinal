import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AppShell } from "@/components/shell/app-shell";
import type { NavEntry } from "@/components/shell/nav";
import { THEME_COOKIE } from "@/server/auth/config";
import { requireSession } from "@/server/auth/session";
import { can } from "@/server/rbac/can";

const ADMIN_NAV = [
  { href: "/admin", key: "overview", icon: "layout", exact: true },
  { href: "/admin/shops", key: "shops", icon: "store" },
  { href: "/admin/users", key: "users", icon: "users" },
  { href: "/profile", key: "profile", icon: "user" },
] as const;
const SHOP_NAV = [
  { href: "/dashboard", key: "home", icon: "layout", exact: true },
  { href: "/pos", key: "pos", icon: "cart", perm: "sales.create" },
  { href: "/products", key: "products", icon: "shirt", perm: "products.view" },
  { href: "/stock", key: "stock", icon: "boxes", perm: "stock.view" },
  { href: "/sales", key: "sales", icon: "receipt", perm: "sales.view" },
  { href: "/expenses", key: "expenses", icon: "wallet", perm: "expenses.view" },
  { href: "/reports", key: "reports", icon: "chart", perm: "reports.view" },
  { href: "/profit", key: "profit", icon: "layout", perm: "reports.view_profit" },
  { href: "/staff", key: "staff", icon: "users", perm: "staff.view" },
  { href: "/profile", key: "profile", icon: "user" },
] as const;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  if (s.mustChangePassword) redirect("/change-password");
  const [t, tr, jar] = await Promise.all([getTranslations("nav"), getTranslations("roles"), cookies()]);
  const m = s.memberships[0];
  const base: readonly { href: string; key: string; icon: NavEntry["icon"]; exact?: boolean; perm?: string }[] = s.isSuperAdmin ? ADMIN_NAV : SHOP_NAV;
  const items: NavEntry[] = base
    .filter((i) => !i.perm || (m && can(s, m.shopId, i.perm as "staff.view")))
    .map((i) => ({ href: i.href, icon: i.icon, exact: i.exact, label: t(i.key) }));
  const context = s.isSuperAdmin ? "Super Admin" : (m?.shop.name ?? "");
  const roleLabel = s.isSuperAdmin ? "Super Admin" : m?.role.key ? tr(m.role.key) : (m?.role.name ?? "");
  const theme = jar.get(THEME_COOKIE)?.value === "dark" ? "dark" : "light";
  return <AppShell items={items} context={context} userName={s.fullName} roleLabel={roleLabel} theme={theme}>{children}</AppShell>;
}
