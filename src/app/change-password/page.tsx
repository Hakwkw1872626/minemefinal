import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { Brand } from "@/components/shell/app-shell";
import { Card } from "@/components/ui/primitives";
import { ChangePasswordForm } from "@/components/change-password-form";
import { LanguageSwitcher } from "@/components/language-switcher";
import { LogoutButton } from "@/components/logout-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { THEME_COOKIE } from "@/server/auth/config";
import { requireSession } from "@/server/auth/session";

export default async function ChangePasswordPage() {
  const s = await requireSession();
  const [t, jar] = await Promise.all([getTranslations("changePassword"), cookies()]);
  const theme = jar.get(THEME_COOKIE)?.value === "dark" ? "dark" : "light";
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-8 pt-[max(2rem,env(safe-area-inset-top))]">
      <div className="flex items-center justify-between"><Brand /><div className="flex items-center gap-2"><ThemeToggle initial={theme} /><LanguageSwitcher /></div></div>
      <Card className="space-y-6 p-6 sm:p-8">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">{t("title")}</h1>
          {s.mustChangePassword && <p className="text-sm text-muted">{t("forcedHint")}</p>}
        </div>
        <ChangePasswordForm />
      </Card>
      <LogoutButton variant="ghost" full />
    </main>
  );
}
