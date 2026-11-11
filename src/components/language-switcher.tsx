"use client";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { cx } from "./ui/primitives";

export function LanguageSwitcher() {
  const current = useLocale();
  const t = useTranslations("common");
  const router = useRouter();
  const [pending, start] = useTransition();

  async function change(locale: "ru" | "uz") {
    if (locale === current) return;
    await fetch("/api/auth/locale", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ locale }) });
    start(() => router.refresh());
  }

  return (
    <div role="group" aria-label={t("language")} className={cx("inline-flex rounded-xl bg-surface-2 p-1", pending && "opacity-60")}>
      {(["ru", "uz"] as const).map((l) => (
        <button key={l} type="button" onClick={() => change(l)} aria-pressed={current === l}
          className={cx("h-9 min-w-11 rounded-lg px-2.5 text-sm font-bold uppercase transition",
            current === l ? "bg-surface text-fg shadow-sm" : "text-muted")}>
          {l}
        </button>
      ))}
    </div>
  );
}
