"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ClipboardCheck, Plus } from "lucide-react";
import { Button, Card, ErrorBox } from "@/components/ui/primitives";
import { ConfirmModal, useToast } from "@/components/ui/client";
import { api } from "@/lib/api-client";
import { useErrorText } from "@/lib/use-error-text";

export function StartInventoryButton({ shopId }: { shopId: string }) {
  const t = useTranslations("stock"); const errText = useErrorText(); const router = useRouter(); const toast = useToast(); const [loading, setLoading] = useState(false);
  async function run() {
    setLoading(true);
    const r = await api<{ id: string }>(`/api/shops/${shopId}/inventories`, "POST", {});
    setLoading(false);
    if (!r.ok) { toast.error(errText(r.code)); return; }
    router.push(`/stock/inventory/${r.id}`);
  }
  return <Button onClick={run} loading={loading}><Plus size={18} />{t("startInventory")}</Button>;
}

type Item = { variantId: string; expectedQty: number; countedQty: number | null; name: string; color: string; size: string };

/** Подсчёт: вводим фактическое количество; «сохранить» не закрывает инвентаризацию, «завершить» применяет разницу к складу. */
export function InventoryCounter({ shopId, id, items, readOnly }: { shopId: string; id: string; items: Item[]; readOnly: boolean }) {
  const t = useTranslations("stock"); const errText = useErrorText(); const router = useRouter(); const toast = useToast();
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(items.map((i) => [i.variantId, i.countedQty === null ? "" : String(i.countedQty)])));
  const [loading, setLoading] = useState<"save" | "close" | null>(null); const [confirm, setConfirm] = useState(false); const [error, setError] = useState<string | null>(null);
  const payload = () => items.map((i) => ({ variantId: i.variantId, countedQty: vals[i.variantId] === "" ? null : Number(vals[i.variantId]) }));
  const diffs = items.filter((i) => vals[i.variantId] !== "" && Number(vals[i.variantId]) !== i.expectedQty).length;
  const base = `/api/shops/${shopId}/inventories/${id}`;

  async function save(): Promise<boolean> {
    setError(null);
    const r = await api(base, "PATCH", { items: payload() });
    if (!r.ok) { setError(errText(r.code)); return false; }
    return true;
  }
  async function onSave() { setLoading("save"); if (await save()) { toast.success(t("saved")); router.refresh(); } setLoading(null); }
  async function onClose() {
    setLoading("close");
    if (await save()) {
      const r = await api(`${base}/close`, "POST");
      if (!r.ok) setError(errText(r.code)); else { toast.success(t("inventoryClosed")); router.push("/stock/inventory"); router.refresh(); }
    }
    setLoading(null); setConfirm(false);
  }
  return (
    <div className="space-y-3">
      {error && <ErrorBox>{error}</ErrorBox>}
      <div className="space-y-2">
        {items.map((i) => {
          const v = vals[i.variantId], diff = v === "" ? null : Number(v) - i.expectedQty;
          return (
            <Card key={i.variantId} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{i.name}</p><p className="truncate text-xs text-muted">{i.color} · {i.size} · {t("expected")}: <span className="num">{i.expectedQty}</span></p></div>
              {diff !== null && diff !== 0 && <span className={`num text-sm font-bold ${diff > 0 ? "text-success" : "text-danger"}`}>{diff > 0 ? `+${diff}` : diff}</span>}
              <input inputMode="numeric" disabled={readOnly} value={v} placeholder="—" aria-label={t("counted")}
                onChange={(e) => setVals((s) => ({ ...s, [i.variantId]: e.target.value.replace(/\D/g, "") }))}
                className="num h-12 w-20 rounded-xl border border-line bg-surface text-center text-lg font-bold disabled:opacity-60" />
            </Card>
          );
        })}
      </div>
      {!readOnly && (
        <div className="sticky bottom-20 z-10 grid grid-cols-2 gap-3 rounded-2xl border border-line bg-surface p-3 shadow-lg lg:bottom-4">
          <Button variant="secondary" onClick={onSave} loading={loading === "save"}>{t("saveCounts")}</Button>
          <Button onClick={() => setConfirm(true)}><ClipboardCheck size={18} />{t("finishInventory")}</Button>
        </div>
      )}
      <ConfirmModal open={confirm} onClose={() => setConfirm(false)} onConfirm={onClose} loading={loading === "close"} title={t("finishInventory")} message={t("finishConfirm", { count: diffs })} confirmLabel={t("finishInventory")} />
    </div>
  );
}
