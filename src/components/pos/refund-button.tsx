"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Undo2 } from "lucide-react";
import { Button, ErrorBox, Field, Input } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/client";
import { api } from "@/lib/api-client";
import { useErrorText } from "@/lib/use-error-text";

type Item = { id: string; name: string; color: string; size: string; qty: number; qtyReturned: number };

export function RefundButton({ shopId, saleId, items }: { shopId: string; saleId: string; items: Item[] }) {
  const t = useTranslations("sales"); const tc = useTranslations("common"); const errText = useErrorText(); const router = useRouter(); const toast = useToast();
  const [open, setOpen] = useState(false); const [qty, setQty] = useState<Record<string, number>>({}); const [restock, setRestock] = useState(true); const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false); const [error, setError] = useState<string | null>(null);
  const rows = items.filter((i) => i.qty - i.qtyReturned > 0);
  if (!rows.length) return null;
  const chosen = Object.entries(qty).filter(([, n]) => n > 0).map(([saleItemId, n]) => ({ saleItemId, qty: n }));

  async function submit() {
    setError(null); setLoading(true);
    const r = await api(`/api/shops/${shopId}/sales/${saleId}/refund`, "POST", { items: chosen, restock, reason: reason || undefined });
    setLoading(false);
    if (!r.ok) { setError(errText(r.code)); return; }
    setOpen(false); setQty({}); setReason(""); toast.success(t("refunded")); router.refresh();
  }
  return (
    <>
      <Button variant="secondary" onClick={() => { setError(null); setOpen(true); }}><Undo2 size={18} /> {t("refund")}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t("refund")}>
        <div className="space-y-4">
          {error && <ErrorBox>{error}</ErrorBox>}
          {rows.map((i) => (
            <div key={i.id} className="flex items-center gap-3">
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{i.name}</p><p className="truncate text-xs text-muted">{i.color} · {i.size} · {t("canReturn", { n: i.qty - i.qtyReturned })}</p></div>
              <Input className="w-20" inputMode="numeric" value={qty[i.id] ? String(qty[i.id]) : ""} placeholder="0"
                onChange={(e) => setQty((s) => ({ ...s, [i.id]: Math.min(Number(e.target.value.replace(/\D/g, "") || 0), i.qty - i.qtyReturned) }))} />
            </div>
          ))}
          <label className="flex min-h-11 items-center gap-3 text-sm font-medium"><input type="checkbox" className="h-5 w-5" checked={restock} onChange={(e) => setRestock(e.target.checked)} />{t("restock")}</label>
          <Field label={t("reason")}><Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} /></Field>
          <div className="grid grid-cols-2 gap-3"><Button variant="secondary" onClick={() => setOpen(false)}>{tc("cancel")}</Button><Button loading={loading} disabled={!chosen.length} onClick={submit}>{t("doRefund")}</Button></div>
        </div>
      </Modal>
    </>
  );
}
