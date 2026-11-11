"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations, useLocale } from "next-intl";
import { Minus, Plus, Search, ShoppingCart, Trash2 } from "lucide-react";
import { Button, ErrorBox, Field, Input, Select } from "@/components/ui/primitives";
import { Modal, useToast } from "@/components/ui/client";
import { api } from "@/lib/api-client";
import { formatMoney } from "@/lib/money";
import { useErrorText } from "@/lib/use-error-text";

export type PosVariant = { id: string; name: string; sku: string; brand: string | null; color: string; hex: string | null; size: string; price: number; quantity: number };
type Line = { qty: number; discount: number };
const digits = (v: string) => v.replace(/\D/g, "");
const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k${Date.now()}${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, "");

/** Касса: поиск → тап по товару → корзина → оплата. Один ключ идемпотентности на корзину: повторное нажатие не создаёт вторую продажу. */
export function PosClient({ shopId, variants, canDiscount }: { shopId: string; variants: PosVariant[]; canDiscount: boolean }) {
  const t = useTranslations("pos"); const tc = useTranslations("common"); const errText = useErrorText(); const locale = useLocale(); const router = useRouter(); const toast = useToast();
  const [q, setQ] = useState(""); const [cart, setCart] = useState<Record<string, Line>>({});
  const [open, setOpen] = useState(false); const [method, setMethod] = useState("CASH"); const [name, setName] = useState(""); const [phone, setPhone] = useState(""); const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false); const [error, setError] = useState<string | null>(null);
  const key = useRef(newKey()); 
  // Найденные поиском варианты запоминаем, чтобы корзина не теряла позиции при смене запроса.
  const [results, setResults] = useState<PosVariant[] | null>(null); const [searching, setSearching] = useState(false); const [rev, setRev] = useState(0);
  const [seen, setSeen] = useState<PosVariant[]>([]);
  const byId = useMemo(() => new Map([...seen, ...(results ?? []), ...variants].map((v) => [v.id, v] as const)), [seen, results, variants]);
  const money = (n: number) => formatMoney(n, locale);

  // Серверный поиск с задержкой 250 мс; устаревшие ответы отбрасываются.
  useEffect(() => {
    const s = q.trim();
    if (!s) { setResults(null); setSearching(false); return; }
    setSearching(true);
    const ctrl = new AbortController();
    const id = setTimeout(async () => {
      try {
        const res = await fetch(`/api/shops/${shopId}/pos/search?q=${encodeURIComponent(s)}`, { signal: ctrl.signal, cache: "no-store" });
        const data = await res.json();
        if (data.ok) { setResults(data.items as PosVariant[]); setSeen((p) => [...p, ...(data.items as PosVariant[])].slice(-300)); }
      } catch { /* отменённый или неудачный запрос: остаётся прежний список */ }
      if (!ctrl.signal.aborted) setSearching(false);
    }, 250);
    return () => { clearTimeout(id); ctrl.abort(); };
  }, [q, shopId, rev]);
  const found = q.trim() ? (results ?? []) : variants;

  const ids = Object.keys(cart).filter((id) => byId.has(id));
  const subtotal = ids.reduce((s, id) => s + byId.get(id)!.price * cart[id].qty, 0);
  const discount = ids.reduce((s, id) => s + cart[id].discount, 0);
  const count = ids.reduce((s, id) => s + cart[id].qty, 0);

  const add = (v: PosVariant) => setCart((c) => { const cur = c[v.id]?.qty ?? 0; return cur >= v.quantity ? c : { ...c, [v.id]: { qty: cur + 1, discount: c[v.id]?.discount ?? 0 } }; });
  const setQty = (id: string, qty: number) => setCart((c) => {
    if (qty <= 0) { const n = { ...c }; delete n[id]; return n; }
    const max = byId.get(id)!.quantity; const q2 = Math.min(qty, max);
    const gross = byId.get(id)!.price * q2;
    return { ...c, [id]: { qty: q2, discount: Math.min(c[id].discount, gross) } };
  });
  const setDiscount = (id: string, d: number) => setCart((c) => ({ ...c, [id]: { ...c[id], discount: Math.min(d, byId.get(id)!.price * c[id].qty) } }));

  async function submit() {
    setError(null); setLoading(true);
    const r = await api<{ id: string; number: number }>(`/api/shops/${shopId}/sales`, "POST", {
      idempotencyKey: key.current, paymentMethod: method, note: note || undefined, customerName: name || undefined, customerPhone: phone || undefined,
      items: ids.map((id) => ({ variantId: id, qty: cart[id].qty, discount: cart[id].discount })),
    });
    setLoading(false);
    if (!r.ok) { setError(errText(r.code)); if (r.code === "insufficient_stock" || r.code === "not_found") router.refresh(); return; }
    key.current = newKey(); setSeen([]); setResults(null); setRev((x) => x + 1); setCart({}); setOpen(false); setName(""); setPhone(""); setNote(""); setMethod("CASH");
    toast.success(t("sold", { number: r.number })); router.refresh();
  }

  return (
    <>
      <div className="relative mb-4">
        <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} className="pl-10" autoFocus />
      </div>
      {found.length === 0 ? <p className="py-10 text-center text-muted">{searching ? "…" : t("nothing")}</p> : (
        <div className="grid gap-2 pb-28 sm:grid-cols-2 xl:grid-cols-3">
          {found.map((v) => {
            const inCart = cart[v.id]?.qty ?? 0;
            return (
              <button key={v.id} type="button" onClick={() => add(v)} disabled={inCart >= v.quantity}
                className="flex min-h-16 items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left transition active:scale-[0.99] disabled:opacity-50">
                <span className="h-8 w-8 shrink-0 rounded-full border border-line" style={{ background: v.hex ?? "transparent" }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{v.name}</span>
                  <span className="block truncate text-xs text-muted">{v.color} · {v.size} · {t("left", { n: v.quantity })}</span>
                </span>
                <span className="shrink-0 text-right"><span className="num block font-bold">{money(v.price)}</span>{inCart > 0 && <span className="text-xs font-semibold text-brand">× {inCart}</span>}</span>
              </button>
            );
          })}
        </div>
      )}
      {found.length >= 60 && <p className="pb-28 text-center text-xs text-muted">{t("moreHint", { n: 60 })}</p>}

      {count > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 px-4 lg:bottom-4 lg:left-auto lg:right-6 lg:w-96 lg:px-0">
          <Button full onClick={() => { setError(null); setOpen(true); }}>
            <ShoppingCart size={20} /> {t("cart")} · {count} · {money(subtotal - discount)}
          </Button>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={t("cart")}>
        <div className="space-y-4">
          {error && <ErrorBox>{error}</ErrorBox>}
          <div className="space-y-2">
            {ids.map((id) => {
              const v = byId.get(id)!; const l = cart[id];
              return (
                <div key={id} className="rounded-2xl border border-line p-3">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1"><p className="truncate font-semibold">{v.name}</p><p className="truncate text-xs text-muted">{v.color} · {v.size} · {money(v.price)}</p></div>
                    <button type="button" aria-label={tc("delete")} onClick={() => setQty(id, 0)} className="flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-surface-2"><Trash2 size={18} /></button>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <button type="button" aria-label="−" onClick={() => setQty(id, l.qty - 1)} className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-2"><Minus size={18} /></button>
                      <span className="num w-10 text-center text-lg font-bold">{l.qty}</span>
                      <button type="button" aria-label="+" onClick={() => setQty(id, l.qty + 1)} disabled={l.qty >= v.quantity} className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-2 disabled:opacity-40"><Plus size={18} /></button>
                    </div>
                    <span className="num font-bold">{money(v.price * l.qty - l.discount)}</span>
                  </div>
                  {canDiscount && (
                    <div className="mt-2"><Input inputMode="numeric" placeholder={t("discount")} value={l.discount ? String(l.discount) : ""} onChange={(e) => setDiscount(id, Number(digits(e.target.value) || 0))} /></div>
                  )}
                </div>
              );
            })}
          </div>
          <Field label={t("payment")}>
            <Select value={method} onChange={(e) => setMethod(e.target.value)}>
              {["CASH", "CARD", "TRANSFER", "OTHER"].map((m) => <option key={m} value={m}>{t(`methods.${m}`)}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("customerName")}><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></Field>
            <Field label={t("customerPhone")}><Input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} /></Field>
          </div>
          <Field label={t("note")}><Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></Field>
          <div className="space-y-1 rounded-2xl bg-surface-2 p-4 text-sm">
            {discount > 0 && <div className="flex justify-between text-muted"><span>{t("subtotal")}</span><span className="num">{money(subtotal)}</span></div>}
            {discount > 0 && <div className="flex justify-between text-muted"><span>{t("discountTotal")}</span><span className="num">−{money(discount)}</span></div>}
            <div className="flex justify-between text-lg font-bold"><span>{t("total")}</span><span className="num">{money(subtotal - discount)}</span></div>
          </div>
          <Button full loading={loading} disabled={!ids.length} onClick={submit}>{t("checkout")}</Button>
        </div>
      </Modal>
    </>
  );
}
