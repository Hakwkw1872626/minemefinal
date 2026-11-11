"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Moon, Sun } from "lucide-react";
import { cx } from "./ui/primitives";

export function ThemeToggle({ initial, labeled }: { initial: "light" | "dark"; labeled?: boolean }) {
  const t = useTranslations("common");
  const router = useRouter();
  const [theme, setTheme] = useState(initial);
  async function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    await fetch("/api/auth/theme", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ theme: next }) });
    router.refresh();
  }
  const Icon = theme === "dark" ? Sun : Moon;
  return (
    <button type="button" onClick={toggle} aria-label={t("theme")}
      className={cx("flex items-center justify-center gap-2 rounded-xl bg-surface-2 text-sm font-semibold text-fg transition hover:brightness-95", labeled ? "h-11 px-4" : "h-11 w-11")}>
      <Icon size={18} />
      {labeled && (theme === "dark" ? t("light") : t("dark"))}
    </button>
  );
}
