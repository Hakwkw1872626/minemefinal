"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button, ErrorBox, Field, Input, Select } from "@/components/ui/primitives";
import { ConfirmModal, Modal, useToast } from "@/components/ui/client";
import { api } from "@/lib/api-client";
import { useErrorText } from "@/lib/use-error-text";

const CATS = ["RENT", "SALARY", "UTILITIES", "TRANSPORT", "ADVERTISING", "OTHER"];
export type EditableExpense = { id: string; title: string; category: string; amount: number; date: string; comment: string | null };
const today = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);

/** Добавление (expense не задан) или изменение расхода в одном окне. */
export function ExpenseForm({ shopId, expense }: { shopId: string; expense?: EditableExpense }) {
  const t = useTranslations("expenses"); const tc = useTranslations("common"); const errText = useErrorText(); const router = useRouter(); const toast = useToast();
  const [open, setOpen] = useState(false); const [loading, setLoading] = useState(false); const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState(""); const [category, setCategory] = useState("OTHER"); const [amount, setAmount] = useState(""); const [date, setDate] = useState(today()); const [comment, setComment] = useState("");
  const show = () => {
    setTitle(expense?.title ?? ""); setCategory(expense?.category ?? "OTHER"); setAmount(expense ? String(expense.amount) : ""); setDate(expense?.date ?? today()); setComment(expense?.comment ?? ""); setError(null); setOpen(true);
  };
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(null); setLoading(true);
    const body = { title, category, amount: Number(amount), date, comment: comment || undefined };
    const r = expense ? await api(`/api/shops/${shopId}/expenses/${expense.id}`, "PATCH", body) : await api(`/api/shops/${shopId}/expenses`, "POST", body);
    setLoading(false);
    if (!r.ok) { setError(errText(r.code)); return; }
    setOpen(false); toast.success(t(expense ? "saved" : "added")); router.refresh();
  }
  return (
    <>
      {expense
        ? <button type="button" className="flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-surface-2" aria-label={tc("edit")} onClick={show}><Pencil size={18} /></button>
        : <Button size="sm" onClick={show}><Plus size={16} />{t("add")}</Button>}
      <Modal open={open} onClose={() => setOpen(false)} title={t(expense ? "edit" : "add")}>
        <form onSubmit={submit} className="space-y-4">
          {error && <ErrorBox>{error}</ErrorBox>}
          <Field label={t("name")}><Input value={title} onChange={(e) => setTitle(e.target.value)} required minLength={2} maxLength={120} autoFocus={!expense} /></Field>
          <Field label={t("category")}><Select value={category} onChange={(e) => setCategory(e.target.value)}>{CATS.map((c) => <option key={c} value={c}>{t(`cats.${c}`)}</option>)}</Select></Field>
          <Field label={t("amount")}><Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} required /></Field>
          <Field label={t("date")}><Input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} required /></Field>
          <Field label={t("comment")}><Input value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} /></Field>
          <div className="grid grid-cols-2 gap-3"><Button type="button" variant="secondary" onClick={() => setOpen(false)}>{tc("cancel")}</Button><Button type="submit" loading={loading}>{tc("save")}</Button></div>
        </form>
      </Modal>
    </>
  );
}

export function DeleteExpenseButton({ shopId, id, name }: { shopId: string; id: string; name: string }) {
  const t = useTranslations("expenses"); const tc = useTranslations("common"); const errText = useErrorText(); const router = useRouter(); const toast = useToast();
  const [open, setOpen] = useState(false); const [loading, setLoading] = useState(false);
  async function run() {
    setLoading(true); const r = await api(`/api/shops/${shopId}/expenses/${id}`, "DELETE"); setLoading(false);
    if (!r.ok) { toast.error(errText(r.code)); return; }
    setOpen(false); toast.success(t("deleted")); router.refresh();
  }
  return (
    <>
      <button type="button" className="flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-surface-2" aria-label={tc("delete")} onClick={() => setOpen(true)}><Trash2 size={18} /></button>
      <ConfirmModal open={open} onClose={() => setOpen(false)} onConfirm={run} loading={loading} danger title={t("delete")} message={t("deleteConfirm", { name })} confirmLabel={tc("delete")} />
    </>
  );
}
