"use client";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { CheckCircle2, Eye, EyeOff, X, XCircle } from "lucide-react";
import { Button, cx, inputCls } from "./primitives";

// ── Поле пароля с показом/скрытием ──
export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const t = useTranslations("common");
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={show ? "text" : "password"} className={cx(inputCls, "pr-12")} />
      <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? t("hide") : t("show")}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-muted">
        {show ? <EyeOff size={20} /> : <Eye size={20} />}
      </button>
    </div>
  );
}

// ── Модальное окно: на телефоне — нижняя шторка, на компьютере — диалог по центру ──
export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const t = useTranslations("common");
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="anim-fade absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="anim-sheet relative flex max-h-[92dvh] w-full flex-col rounded-t-3xl border border-line bg-surface shadow-card sm:max-w-lg sm:rounded-3xl">
        <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-5">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label={t("close")} className="flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-surface-2"><X size={20} /></button>
        </div>
        <div className="overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

// ── Подтверждение опасных действий ──
export function ConfirmModal({ open, onClose, onConfirm, title, message, confirmLabel, danger, loading }:
  { open: boolean; onClose: () => void; onConfirm: () => void; title: string; message: string; confirmLabel: string; danger?: boolean; loading?: boolean }) {
  const t = useTranslations("common");
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <p className="text-sm text-muted">{message}</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Button variant="secondary" onClick={onClose} disabled={loading}>{t("cancel")}</Button>
        <Button variant={danger ? "danger" : "primary"} onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
      </div>
    </Modal>
  );
}

// ── Toast-уведомления ──
type Toast = { id: number; kind: "success" | "error"; text: string };
const ToastCtx = createContext<{ success: (t: string) => void; error: (t: string) => void }>({ success: () => {}, error: () => {} });
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast["kind"], text: string) => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s.slice(-2), { id, kind, text }]);
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={{ success: (t) => push("success", t), error: (t) => push("error", t) }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:items-end lg:px-6">
        {items.map((i) => (
          <div key={i.id} role="status" className="anim-toast pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-2xl border border-line bg-surface px-4 py-3 text-sm font-medium shadow-card">
            {i.kind === "success" ? <CheckCircle2 size={18} className="shrink-0 text-success" /> : <XCircle size={18} className="shrink-0 text-danger" />}
            {i.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ── Окно с выданными данными для входа (пароль показывается один раз) ──
export function CredentialsModal({ open, onClose, title, note, login, password }:
  { open: boolean; onClose: () => void; title: string; note: string; login: string; password: string }) {
  const tc = useTranslations("common");
  const toast = useToast();
  const text = `${tc("login")}: ${login}\n${tc("tempPassword")}: ${password}`;
  async function copy() {
    try { await navigator.clipboard.writeText(text); toast.success(tc("copied")); } catch { toast.error(tc("copyFailed")); }
  }
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <p className="mb-4 text-sm text-muted">{note}</p>
      <dl className="space-y-3 rounded-2xl bg-surface-2 p-4">
        <div><dt className="text-xs text-muted">{tc("login")}</dt><dd className="num break-all text-base font-bold">{login}</dd></div>
        <div><dt className="text-xs text-muted">{tc("tempPassword")}</dt><dd className="num break-all font-mono text-base font-bold">{password}</dd></div>
      </dl>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Button variant="secondary" onClick={copy}>{tc("copy")}</Button>
        <Button onClick={onClose}>{tc("close")}</Button>
      </div>
    </Modal>
  );
}

// ── Переключатель (крупная зона нажатия) ──
export function Switch({ checked, onChange, disabled, label }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className={cx("relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-40", checked ? "bg-brand" : "bg-line")}>
      <span className={cx("absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all", checked ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}
