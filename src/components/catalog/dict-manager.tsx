"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button, Card, ErrorBox, Field, Input, Select } from "@/components/ui/primitives";
import { ConfirmModal, Modal, useToast } from "@/components/ui/client";
import { api } from "@/lib/api-client";
import { useErrorText } from "@/lib/use-error-text";

export type DictItem = { id: string; name: string; nameUz: string; sizeGroup?: string; hex?: string | null };
type Kind = "categories" | "sizes" | "colors";
const GROUPS = ["MONTHS", "HEIGHT", "LETTER", "SHOE", "CUSTOM"];

export function DictManager({ shopId, kind, items }: { shopId: string; kind: Kind; items: DictItem[] }) {
  const t = useTranslations("catalog"); const tc = useTranslations("common"); const tg = useTranslations("sizeGroups");
  const errText = useErrorText(); const router = useRouter(); const toast = useToast();
  const [edit, setEdit] = useState<DictItem | "new" | null>(null); const [del, setDel] = useState<DictItem | null>(null);
  const [f, setF] = useState({ name: "", nameUz: "", sizeGroup: "CUSTOM", hex: "#888888" });
  const [loading, setLoading] = useState(false); const [error, setError] = useState<string | null>(null);

  function open(i: DictItem | "new") {
    setEdit(i); setError(null);
    setF(i === "new" ? { name: "", nameUz: "", sizeGroup: "CUSTOM", hex: "#888888" } : { name: i.name, nameUz: i.nameUz, sizeGroup: i.sizeGroup ?? "CUSTOM", hex: i.hex ?? "#888888" });
  }
  async function save(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setError(null);
    const body = kind === "sizes" ? { sizeGroup: f.sizeGroup, label: f.name, labelUz: f.nameUz } : kind === "colors" ? { name: f.name, nameUz: f.nameUz, hex: f.hex } : { name: f.name, nameUz: f.nameUz };
    const isNew = edit === "new";
    const r = await api(isNew ? `/api/shops/${shopId}/catalog/${kind}` : `/api/shops/${shopId}/catalog/${kind}/${(edit as DictItem).id}`, isNew ? "POST" : "PATCH", body);
    setLoading(false);
    if (!r.ok) { setError(errText(r.code)); return; }
    setEdit(null); toast.success(tc("saved")); router.refresh();
  }
  async function remove() {
    if (!del) return;
    setLoading(true);
    const r = await api(`/api/shops/${shopId}/catalog/${kind}/${del.id}`, "DELETE");
    setLoading(false); setDel(null);
    if (!r.ok) { toast.error(errText(r.code)); return; }
    toast.success(t("itemDeleted")); router.refresh();
  }

  const groups = kind === "sizes" ? GROUPS.map((g) => ({ g, list: items.filter((i) => i.sizeGroup === g) })).filter((x) => x.list.length) : [{ g: "", list: items }];
  const row = (i: DictItem) => (
    <div key={i.id} className="flex items-center gap-3 px-4 py-2.5">
      {kind === "colors" && <span className="h-5 w-5 shrink-0 rounded-full border border-black/15" style={{ background: i.hex ?? "#ccc" }} />}
      <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{i.name}</p>{i.nameUz && i.nameUz !== i.name && <p className="truncate text-xs text-muted">{i.nameUz}</p>}</div>
      <button type="button" onClick={() => open(i)} aria-label={tc("edit")} className="flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-surface-2"><Pencil size={17} /></button>
      <button type="button" onClick={() => setDel(i)} aria-label={tc("delete")} className="flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-surface-2"><Trash2 size={17} /></button>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-muted">{t("dictHint")}</p>
        <Button size="sm" onClick={() => open("new")}><Plus size={16} />{t("addItem")}</Button>
      </div>
      {groups.map(({ g, list }) => (
        <div key={g || "all"}>
          {g && <p className="mb-1.5 px-1 text-xs font-bold uppercase tracking-wide text-muted">{tg(g)}</p>}
          <Card pad={false} className="divide-y divide-line overflow-hidden">{list.map(row)}</Card>
        </div>
      ))}

      <Modal open={edit !== null} onClose={() => setEdit(null)} title={edit === "new" ? t("addItem") : tc("edit")}>
        <form onSubmit={save} className="space-y-4">
          {error && <ErrorBox>{error}</ErrorBox>}
          {kind === "sizes" && (
            <Field label={t("sizeGroup")}><Select value={f.sizeGroup} onChange={(e) => setF({ ...f, sizeGroup: e.target.value })}>{GROUPS.map((g) => <option key={g} value={g}>{tg(g)}</option>)}</Select></Field>
          )}
          <Field label={kind === "sizes" ? t("sizeLabel") : t("itemName")}><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required maxLength={40} /></Field>
          <Field label={kind === "sizes" ? t("sizeLabelUz") : t("itemNameUz")}><Input value={f.nameUz} onChange={(e) => setF({ ...f, nameUz: e.target.value })} maxLength={40} /></Field>
          {kind === "colors" && <Field label={t("colorHex")}><input type="color" value={f.hex} onChange={(e) => setF({ ...f, hex: e.target.value })} className="h-12 w-full cursor-pointer rounded-xl border border-line bg-surface p-1" /></Field>}
          <div className="grid grid-cols-2 gap-3"><Button type="button" variant="secondary" onClick={() => setEdit(null)}>{tc("cancel")}</Button><Button type="submit" loading={loading}>{tc("save")}</Button></div>
        </form>
      </Modal>
      <ConfirmModal open={!!del} onClose={() => setDel(null)} onConfirm={remove} loading={loading} danger title={tc("delete")} message={t("deleteItemConfirm", { name: del?.name ?? "" })} confirmLabel={tc("delete")} />
    </div>
  );
}
