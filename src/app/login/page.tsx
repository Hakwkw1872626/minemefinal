import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Brand } from "@/components/shell/app-shell";
import { Card } from "@/components/ui/primitives";
import { LoginForm } from "@/components/login-form";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { THEME_COOKIE } from "@/server/auth/config";
import { getSession, homeFor } from "@/server/auth/session";

export default async function LoginPage() {
  const s = await getSession();
  if (s) redirect(homeFor(s));
  const [t, jar] = await Promise.all([getTranslations("auth"), cookies()]);
  const theme = jar.get(THEME_COOKIE)?.value === "dark" ? "dark" : "light";
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-8 pt-[max(2rem,env(safe-area-inset-top))]">
      <div className="flex items-center justify-between"><Brand /><div className="flex items-center gap-2"><ThemeToggle initial={theme} /><LanguageSwitcher /></div></div>
      <Card className="space-y-6 p-6 sm:p-8">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">{t("title")}</h1>
          <p className="text-sm text-muted">{t("subtitle")}</p>
        </div>
        <LoginForm />
      </Card>
    </main>
  );
}
