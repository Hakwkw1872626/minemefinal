"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Select } from "@/components/ui/primitives";

export function ProductFilters({ categories }: { categories: { id: string; label: string }[] }) {
  const t = useTranslations("catalog"); const tg = useTranslations("catalog.gender");
  const router = useRouter(); const path = usePathname(); const sp = useSearchParams();
  function set(key: string, value: string) {
    const next = new URLSearchParams(sp.toString());
    if (value) next.set(key, value); else next.delete(key);
    next.delete("page");
    router.replace(next.toString() ? `${path}?${next}` : path);
  }
  return (
    <div className="grid grid-cols-2 gap-3">
      <Select value={sp.get("category") ?? ""} onChange={(e) => set("category", e.target.value)} aria-label={t("category")}>
        <option value="">{t("allCategories")}</option>
        {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </Select>
      <Select value={sp.get("gender") ?? ""} onChange={(e) => set("gender", e.target.value)} aria-label={t("genderLabel")}>
        <option value="">{t("allGenders")}</option>
        {(["BOY", "GIRL", "UNISEX"] as const).map((g) => <option key={g} value={g}>{tg(g)}</option>)}
      </Select>
    </div>
  );
}
