"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button, ErrorBox, Field, Input } from "@/components/ui/primitives";
import { ConfirmModal, Modal, useToast } from "@/components/ui/client";
import { api } from "@/lib/api-client";
import { useErrorText } from "@/lib/use-error-text";
import { ProductFields, type Info } from "./product-fields";
import { rowsToPayload, VariantMatrix, type MatrixRow } from "./variant-matrix";
import type { LocalRefs } from "@/server/catalog/localize";

export function EditProductButton({ shopId, productId, initial, categories }: { shopId: string; productId: string; initial: Info; categories: LocalRefs["categories"] }) {
  const t = useTranslations("catalog"); const tc = useTranslations("common"); const errText = useErrorText(); const router = useRouter(); const toast = useToast();
  const [open, setOpen] = useState(false); const [info, setInfo] = useState<Info>(initial);
  const [loading, setLoading] = useState(false); const [error, setError] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setError(null);
    const r = await api(`/api/shops/${shopId}/products/${productId}`, "PATCH", {
      name: info.name, categoryId: info.categoryId, sku: info.sku, brand: info.brand, gender: info.gender, ageGroup: info.ageGroup || null, description: info.description, photoUrl: info.photoUrl,
    });
    setLoading(false);
    if (!r.ok) { setError(errText(r.code)); return; }
    setOpen(false); toast.success(tc("saved")); router.refresh();
  }
  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => { setInfo(initial); setError(null); setOpen(true); }}><Pencil size={16} />{tc("edit")}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("editProduct")}>
        <form onSubmit={save} className="space-y-4">
          {error && <ErrorBox>{error}</ErrorBox>}
          <ProductFields shopId={shopId} value={info} onChange={setInfo} categories={categories} />
          <div className="grid grid-cols-2 gap-3"><Button type="button" variant="secondary" onClick={() => setOpen(false)}>{tc("cancel")}</Button><Button type="submit" loading={loading}>{tc("save")}</Button></div>
        </form>
      </Modal>
    </>
  );
}

export function DeleteProductButton({ shopId, productId, name }: { shopId: string; productId: string; name: string }) {
  const t = useTranslations("catalog"); const tc = useTranslations("common"); const errText = useErrorText(); const router = useRouter(); const toast = useToast();
  const [open, setOpen] = useState(false); const [loading, setLoading] = useState(false);
  async function run() {
    setLoading(true);
    const r = await api(`/api/shops/${shopId}/products/${productId}`, "DELETE");
    setLoading(false); setOpen(false);
    if (!r.ok) { toast.error(errText(r.code)); return; }
    toast.success(t("deleted")); router.push("/products"); router.refresh();
  }
  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}><Trash2 size={16} />{tc("delete")}</Button>
      <ConfirmModal open={open} onClose={() => setOpen(false)} onConfirm={run} loading={loading} danger title={t("delete")} message={t("deleteConfirm", { name })} confirmLabel={t("delete")} />
    </>
  );
}

export function AddVariantsButton({ shopId, productId, refs, canCost, existing }: { shopId: string; productId: string; refs: LocalRefs; canCost: boolean; existing: string[] }) {
  const t = useTranslations("catalog"); const tc = useTranslations("common"); const errText = useErrorText(); const router = useRouter(); const toast = useToast();
  const [open, setOpen] = useState(false); const [rows, setRows] = useState<MatrixRow[]>([]);
  const [loading, setLoading] = useState(false); const [error, setError] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    if (!rows.length) { setError(t("noRows")); return; }
    if (rows.some((r) => !Number(r.salePrice))) { setError(t("needPrice")); return; }
    setLoading(true);
    const r = await api(`/api/shops/${shopId}/products/${productId}/variants`, "POST", { variants: rowsToPayload(rows, canCost) });
    setLoading(false);
    if (!r.ok) { setError(errText(r.code)); return; }
    setOpen(false); setRows([]); toast.success(t("variantsAdded")); router.refresh();
  }
  return (
    <>
      <Button size="sm" className="col-span-2 sm:col-span-1" onClick={() => { setError(null); setOpen(true); }}><Plus size={16} />{t("addVariants")}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("addVariants")}>
        <form onSubmit={save} className="space-y-4">
          {error && <ErrorBox>{error}</ErrorBox>}
          <VariantMatrix colors={refs.colors} sizes={refs.sizes} canCost={canCost} blocked={new Set(existing)} rows={rows} onChange={setRows} />
          <div className="sticky bottom-0 -mx-5 grid grid-cols-2 gap-3 border-t border-line bg-surface px-5 pt-3"><Button type="button" variant="secondary" onClick={() => setOpen(false)}>{tc("cancel")}</Button><Button type="submit" loading={loading}>{tc("save")}</Button></div>
        </form>
      </Modal>
    </>
  );
}

export function VariantActions({ shopId, productId, variant, canEdit, canDelete }:
  { shopId: string; productId: string; variant: { id: string; label: string; salePrice: number; lowStockAt: number | null }; canEdit: boolean; canDelete: boolean }) {
  const t = useTranslations("catalog"); const tc = useTranslations("common"); const errText = useErrorText(); const router = useRouter(); const toast = useToast();
  const [modal, setModal] = useState<"edit" | "delete" | null>(null); const [loading, setLoading] = useState(false);
  const [price, setPrice] = useState(String(variant.salePrice)); const [low, setLow] = useState(variant.lowStockAt === null ? "" : String(variant.lowStockAt));
  const [error, setError] = useState<string | null>(null);
  const base = `/api/shops/${shopId}/products/${productId}/variants/${variant.id}`;
  async function save(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setError(null);
    const r = await api(base, "PATCH", { salePrice: Number(price || 0), lowStockAt: low === "" ? null : Number(low) });
    setLoading(false);
    if (!r.ok) { setError(errText(r.code)); return; }
    setModal(null); toast.success(tc("saved")); router.refresh();
  }
  async function remove() {
    setLoading(true);
    const r = await api(base, "DELETE");
    setLoading(false); setModal(null);
    if (!r.ok) { toast.error(errText(r.code)); return; }
    toast.success(t("variantRemoved")); router.refresh();
  }
  return (
    <div className="flex gap-1">
      {canEdit && <button type="button" onClick={() => { setPrice(String(variant.salePrice)); setError(null); setModal("edit"); }} aria-label={tc("edit")} className="flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-surface-2"><Pencil size={17} /></button>}
      {canDelete && <button type="button" onClick={() => setModal("delete")} aria-label={t("removeVariant")} className="flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-surface-2"><Trash2 size={17} /></button>}
      <Modal open={modal === "edit"} onClose={() => setModal(null)} title={`${t("editVariantTitle")} · ${variant.label}`}>
        <form onSubmit={save} className="space-y-4">
          {error && <ErrorBox>{error}</ErrorBox>}
          <Field label={t("price")}><Input inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))} required /></Field>
          <Field label={t("lowStockAt")} hint={t("lowStockAtHint")}><Input inputMode="numeric" value={low} onChange={(e) => setLow(e.target.value.replace(/\D/g, ""))} /></Field>
          <div className="grid grid-cols-2 gap-3"><Button type="button" variant="secondary" onClick={() => setModal(null)}>{tc("cancel")}</Button><Button type="submit" loading={loading}>{tc("save")}</Button></div>
        </form>
      </Modal>
      <ConfirmModal open={modal === "delete"} onClose={() => setModal(null)} onConfirm={remove} loading={loading} danger title={t("removeVariant")} message={t("removeVariantConfirm", { name: variant.label })} confirmLabel={t("removeVariant")} />
    </div>
  );
}
