"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Pencil } from "lucide-react";
import { Button, ErrorBox, Field, Input } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/client";
import { api } from "@/lib/api-client";
import { useErrorText } from "@/lib/use-error-text";

export function EditShopButton({ shop }: { shop: { id: string; name: string; address: string | null; phone: string | null; lowStockThreshold: number } }) {
  const t = useTranslations("shops"); const tc = useTranslations("common");
  const errText = useErrorText(); const router = useRouter(); const toast = useToast();
  const [open, setOpen] = useState(false); const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setLoading(true); setError(null);
    const r = await api(`/api/admin/shops/${shop.id}`, "PATCH", {
      name: f.get("name"), address: f.get("address"), phone: f.get("phone"), lowStockThreshold: f.get("lowStockThreshold"),
    });
    setLoading(false);
    if (!r.ok) { setError(errText(r.code)); return; }
    setOpen(false); toast.success(tc("saved")); router.refresh();
  }

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => { setError(null); setOpen(true); }}><Pencil size={16} />{tc("edit")}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("editTitle")}>
        <form onSubmit={onSubmit} className="space-y-4">
          {error && <ErrorBox>{error}</ErrorBox>}
          <Field label={t("name")}><Input name="name" defaultValue={shop.name} required minLength={2} maxLength={80} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("phone")}><Input name="phone" type="tel" inputMode="tel" defaultValue={shop.phone ?? ""} maxLength={32} /></Field>
            <Field label={t("address")}><Input name="address" defaultValue={shop.address ?? ""} maxLength={200} /></Field>
          </div>
          <Field label={t("lowStock")} hint={t("lowStockHint")}>
            <Input name="lowStockThreshold" type="number" inputMode="numeric" min={0} max={1000} defaultValue={shop.lowStockThreshold} required />
          </Field>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>{tc("cancel")}</Button>
            <Button type="submit" loading={loading}>{tc("save")}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
