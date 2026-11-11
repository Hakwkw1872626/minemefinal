"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, Card, ErrorBox } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/client";
import { api } from "@/lib/api-client";
import { useErrorText } from "@/lib/use-error-text";
import { emptyInfo, ProductFields, type Info } from "./product-fields";
import { rowsToPayload, VariantMatrix, type MatrixRow } from "./variant-matrix";
import type { LocalRefs } from "@/server/catalog/localize";

export function ProductForm({ shopId, refs, canCost }: { shopId: string; refs: LocalRefs; canCost: boolean }) {
  const t = useTranslations("catalog"); const errText = useErrorText(); const router = useRouter(); const toast = useToast();
  const [info, setInfo] = useState<Info>(emptyInfo);
  const [rows, setRows] = useState<MatrixRow[]>([]);
  const [loading, setLoading] = useState(false); const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    if (!info.categoryId) { setError(errText("validation")); return; }
    if (!rows.length) { setError(t("noRows")); return; }
    if (rows.some((r) => !Number(r.salePrice))) { setError(t("needPrice")); return; }
    setLoading(true);
    const r = await api<{ productId: string }>(`/api/shops/${shopId}/products`, "POST", {
      name: info.name, categoryId: info.categoryId, sku: info.sku, brand: info.brand, gender: info.gender,
      ageGroup: info.ageGroup || undefined, description: info.description, photoUrl: info.photoUrl ?? undefined,
      variants: rowsToPayload(rows, canCost),
    });
    if (!r.ok) { setLoading(false); setError(errText(r.code)); return; }
    toast.success(t("created")); router.push(`/products/${r.productId}`); router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-4 pb-4">
      {error && <ErrorBox>{error}</ErrorBox>}
      <Card><ProductFields shopId={shopId} value={info} onChange={setInfo} categories={refs.categories} skuHint /></Card>
      <Card className="space-y-1"><h2 className="mb-3 text-lg font-bold">{t("variants")}</h2>
        <VariantMatrix colors={refs.colors} sizes={refs.sizes} canCost={canCost} rows={rows} onChange={setRows} />
      </Card>
      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 lg:bottom-4">
        <Button type="submit" full loading={loading} className="shadow-card">{t("create")}</Button>
      </div>
    </form>
  );
}
