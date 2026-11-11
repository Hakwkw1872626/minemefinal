"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowDownToLine, SlidersHorizontal, Trash2 } from "lucide-react";
import { Button, ErrorBox, Field, Input, Select } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/client";
import { api } from "@/lib/api-client";
import { useErrorText } from "@/lib/use-error-text";

type Mode = "receipt" | "adjust" | "writeoff";
const digits = (v: string) => v.replace(/\D/g, "");

/** Кнопки «Приход / Корректировка / Списание» для одного варианта; каждая видна только при нужном праве. */
export function StockActions({ shopId, variantId, label, canReceive, canAdjust, canWriteOff }:
  { shopId: string; variantId: string; label: string; canReceive: boolean; canAdjust: boolean; canWriteOff: boolean }) {
  const t = useTranslations("stock"); const tc = useTranslations("common"); const errText = useErrorText(); const router = useRouter(); const toast = useToast();
  const [mode, setMode] = useState<Mode | null>(null); const [loading, setLoading] = useState(false); const [error, setError] = useState<string | null>(null);
  const [qty, setQty] = useState(""); const [cost, setCost] = useState(""); const [reason, setReason] = useState(""); const [dir, setDir] = useState<"up" | "down">("up");
  const open = (m: Mode) => { setQty(""); setCost(""); setReason(""); setDir("up"); setError(null); setMode(m); };

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    const q = Number(qty);
    if (!q) { setError(t("needQty")); return; }
    setLoading(true);
    const base = `/api/shops/${shopId}/stock`;
    const r = mode === "receipt"
      ? await api(`${base}/receipt`, "POST", { items: [{ variantId, quantity: q, unitCost: Number(cost || 0) }], note: reason || undefined })
      : mode === "adjust" ? await api(`${base}/adjust`, "POST", { variantId, direction: dir, quantity: q, reason })
      : await api(`${base}/writeoff`, "POST", { variantId, quantity: q, reason });
    setLoading(false);
    if (!r.ok) { setError(errText(r.code)); return; }
    setMode(null); toast.success(t("done")); router.refresh();
  }
  const btn = "flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-surface-2";
  return (
    <div className="flex gap-1">
      {canReceive && <button type="button" className={btn} aria-label={t("receipt")} onClick={() => open("receipt")}><ArrowDownToLine size={18} /></button>}
      {canAdjust && <button type="button" className={btn} aria-label={t("adjust")} onClick={() => open("adjust")}><SlidersHorizontal size={18} /></button>}
      {canWriteOff && <button type="button" className={btn} aria-label={t("writeoff")} onClick={() => open("writeoff")}><Trash2 size={18} /></button>}
      <Modal open={mode !== null} onClose={() => setMode(null)} title={`${mode ? t(mode) : ""} · ${label}`}>
        <form onSubmit={submit} className="space-y-4">
          {error && <ErrorBox>{error}</ErrorBox>}
          {mode === "adjust" && (
            <Field label={t("direction")}><Select value={dir} onChange={(e) => setDir(e.target.value as "up" | "down")}><option value="up">{t("dirUp")}</option><option value="down">{t("dirDown")}</option></Select></Field>
          )}
          <Field label={t("quantity")}><Input inputMode="numeric" value={qty} onChange={(e) => setQty(digits(e.target.value))} required autoFocus /></Field>
          {mode === "receipt" && <Field label={t("unitCost")}><Input inputMode="numeric" value={cost} onChange={(e) => setCost(digits(e.target.value))} required /></Field>}
          <Field label={mode === "receipt" ? t("note") : t("reason")} hint={mode === "adjust" && dir === "up" ? t("upCostHint") : undefined}>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} required={mode !== "receipt"} minLength={mode === "receipt" ? undefined : 2} maxLength={200} />
          </Field>
          <div className="grid grid-cols-2 gap-3"><Button type="button" variant="secondary" onClick={() => setMode(null)}>{tc("cancel")}</Button><Button type="submit" loading={loading}>{tc("save")}</Button></div>
        </form>
      </Modal>
    </div>
  );
}
