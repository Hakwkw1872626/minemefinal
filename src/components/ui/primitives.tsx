import { Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

// ── Кнопки: одинаковая высота и скругления везде (мин. 44px для пальца) ──
const btnBase =
  "inline-flex select-none items-center justify-center gap-2 rounded-xl font-semibold transition " +
  "active:scale-[.985] disabled:pointer-events-none disabled:opacity-50";
const btnVariants = {
  primary: "bg-brand text-brand-fg hover:bg-brand-hover shadow-sm",
  secondary: "bg-surface-2 text-fg hover:brightness-95 border border-line",
  ghost: "text-fg hover:bg-surface-2",
  danger: "bg-danger text-white hover:brightness-110",
  soft: "bg-brand-soft text-brand hover:brightness-95",
};
const btnSizes = { md: "h-12 px-5 text-[15px]", sm: "h-10 px-4 text-sm", icon: "h-11 w-11" };

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof btnVariants; size?: keyof typeof btnSizes; loading?: boolean; full?: boolean;
};
export function Button({ variant = "primary", size = "md", loading, full, className, children, disabled, ...rest }: ButtonProps) {
  return (
    <button {...rest} disabled={disabled || loading} className={cx(btnBase, btnVariants[variant], btnSizes[size], full && "w-full", className)}>
      {loading && <Loader2 className="animate-spin" size={18} />}
      {children}
    </button>
  );
}
export const linkBtn = (variant: keyof typeof btnVariants = "primary", size: keyof typeof btnSizes = "md") =>
  cx(btnBase, btnVariants[variant], btnSizes[size]);

// ── Карточки ──
export function Card({ children, className, pad = true }: { children: ReactNode; className?: string; pad?: boolean }) {
  return <section className={cx("rounded-2xl border border-line bg-surface shadow-card", pad && "p-4 sm:p-5", className)}>{children}</section>;
}

// ── Бейджи статусов ──
const tones = {
  neutral: "bg-surface-2 text-muted", brand: "bg-brand-soft text-brand",
  success: "bg-success-soft text-success", warning: "bg-warning-soft text-warning", danger: "bg-danger-soft text-danger",
};
export function Badge({ tone = "neutral", children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold", tones[tone])}>{children}</span>;
}

// ── Поля форм ──
export const inputCls =
  "h-12 w-full rounded-xl border border-line bg-surface px-4 text-base text-fg placeholder:text-muted/70 outline-none transition " +
  "focus:border-brand focus:ring-4 focus:ring-brand/15 disabled:opacity-60";
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx(inputCls, p.className)} />;
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cx(inputCls, "appearance-none", p.className)} />;

export const Textarea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={cx(inputCls, "h-auto min-h-24 py-3", p.className)} />;

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {error ? <span className="block text-xs text-danger">{error}</span> : hint ? <span className="block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return <div role="alert" className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">{children}</div>;
}

// ── Заголовок страницы ──
export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1 className="break-words text-2xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

// ── Карточка-показатель ──
export function StatCard({ label, value, hint, icon, tone = "brand" }: { label: string; value: ReactNode; hint?: string; icon?: ReactNode; tone?: keyof typeof tones }) {
  return (
    <Card className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-start sm:gap-3 sm:p-5">
      {icon && <div className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:h-10 sm:w-10", tones[tone])}>{icon}</div>}
      <div className="min-w-0">
        <p className="text-xs font-medium leading-snug text-muted">{label}</p>
        <p className="num mt-0.5 break-words text-[17px] font-bold leading-tight tracking-tight sm:text-xl">{value}</p>
        {hint && <p className="mt-1 text-xs leading-snug text-muted">{hint}</p>}
      </div>
    </Card>
  );
}

// ── Пустое состояние / скелетон ──
export function EmptyState({ icon, title, hint, action }: { icon?: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line px-6 py-14 text-center">
      {icon && <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft text-brand">{icon}</div>}
      <p className="text-base font-semibold">{title}</p>
      {hint && <p className="max-w-sm text-sm text-muted">{hint}</p>}
      {action}
    </div>
  );
}
export const Skeleton = ({ className }: { className?: string }) => <div className={cx("animate-pulse rounded-xl bg-surface-2", className)} />;

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
  return (
    <span style={{ width: size, height: size }} className="inline-flex shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-bold text-brand">{initials}</span>
  );
}
