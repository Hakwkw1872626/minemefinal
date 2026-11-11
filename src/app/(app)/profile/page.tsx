import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { Avatar, Card, PageHeader } from "@/components/ui/primitives";
import { ChangePasswordForm } from "@/components/change-password-form";
import { LanguageSwitcher } from "@/components/language-switcher";
import { LogoutButton } from "@/components/logout-button";
import { InstallApp } from "@/components/pwa";
import { ThemeToggle } from "@/components/theme-toggle";
import { THEME_COOKIE } from "@/server/auth/config";
import { requireSession } from "@/server/auth/session";

export default async function ProfilePage() {
  const s = await requireSession();
  const [t, tc, tr, jar] = await Promise.all([getTranslations("profile"), getTranslations("common"), getTranslations("roles"), cookies()]);
  const m = s.memberships[0];
  const theme = jar.get(THEME_COOKIE)?.value === "dark" ? "dark" : "light";
  const role = s.isSuperAdmin ? "Super Admin" : m?.role.key ? tr(m.role.key) : (m?.role.name ?? "");
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageHeader title={t("title")} />
      <Card className="flex items-center gap-4">
        <Avatar name={s.fullName} size={56} />
        <div className="min-w-0">
          <p className="truncate text-lg font-bold">{s.fullName}</p>
          <p className="num truncate text-sm text-muted">{s.login}</p>
          <p className="truncate text-sm text-muted">{role}{m ? ` · ${m.shop.name}` : ""}</p>
        </div>
      </Card>
      <Card className="space-y-4">
        <h2 className="font-bold">{t("appearance")}</h2>
        <div className="flex items-center justify-between gap-3"><span className="text-sm font-medium">{tc("language")}</span><LanguageSwitcher /></div>
        <div className="flex items-center justify-between gap-3"><span className="text-sm font-medium">{tc("theme")}</span><ThemeToggle initial={theme} labeled /></div>
      </Card>
      <Card className="space-y-3">
        <h2 className="font-bold">{t("pwa")}</h2>
        <InstallApp />
      </Card>
      <Card className="space-y-4">
        <h2 className="font-bold">{t("security")}</h2>
        <ChangePasswordForm inline />
      </Card>
      <div className="lg:hidden"><LogoutButton full /></div>
    </div>
  );
}
