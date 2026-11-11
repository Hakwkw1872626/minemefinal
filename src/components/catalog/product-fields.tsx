"use client";
import { useTranslations } from "next-intl";
import { Field, Input, Select, Textarea, cx } from "@/components/ui/primitives";
import { PhotoUpload } from "./photo-upload";
import type { Opt } from "./variant-matrix";

export type Info = { name: string; categoryId: string; sku: string; brand: string; gender: "BOY" | "GIRL" | "UNISEX"; ageGroup: string; description: string; photoUrl: string | null };
export const AGES = ["NEWBORN", "INFANT", "TODDLER", "PRESCHOOL", "SCHOOL", "TEEN"] as const;

export function ProductFields({ shopId, value, onChange, categories, skuHint }: { shopId: string; value: Info; onChange: (v: Info) => void; categories: Opt[]; skuHint?: boolean }) {
  const t = useTranslations("catalog"); const tgd = useTranslations("catalog.gender"); const tag = useTranslations("catalog.age");
  const set = (p: Partial<Info>) => onChange({ ...value, ...p });
  return (
    <div className="space-y-4">
      <PhotoUpload shopId={shopId} value={value.photoUrl} onChange={(photoUrl) => set({ photoUrl })} />
      <Field label={t("name")}><Input value={value.name} onChange={(e) => set({ name: e.target.value })} required minLength={2} maxLength={120} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("category")}>
          <Select value={value.categoryId} onChange={(e) => set({ categoryId: e.target.value })} required>
            <option value="" disabled>—</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </Select>
        </Field>
        <Field label={t("sku")} hint={skuHint ? t("skuHint") : undefined}><Input value={value.sku} onChange={(e) => set({ sku: e.target.value })} maxLength={40} autoCapitalize="characters" /></Field>
      </div>
      <div>
        <p className="mb-1.5 text-sm font-medium">{t("genderLabel")}</p>
        <div className="grid grid-cols-3 gap-2">
          {(["BOY", "GIRL", "UNISEX"] as const).map((g) => (
            <button key={g} type="button" aria-pressed={value.gender === g} onClick={() => set({ gender: g })}
              className={cx("h-12 rounded-xl border text-sm font-semibold transition", value.gender === g ? "border-brand bg-brand-soft text-brand" : "border-line bg-surface")}>{tgd(g)}</button>
          ))}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("ageGroup")}>
          <Select value={value.ageGroup} onChange={(e) => set({ ageGroup: e.target.value })}>
            <option value="">—</option>
            {AGES.map((a) => <option key={a} value={a}>{tag(a)}</option>)}
          </Select>
        </Field>
        <Field label={t("brand")}><Input value={value.brand} onChange={(e) => set({ brand: e.target.value })} maxLength={60} /></Field>
      </div>
      <Field label={t("description")}><Textarea value={value.description} onChange={(e) => set({ description: e.target.value })} maxLength={1000} rows={3} /></Field>
    </div>
  );
}

export const emptyInfo: Info = { name: "", categoryId: "", sku: "", brand: "", gender: "UNISEX", ageGroup: "", description: "", photoUrl: null };
