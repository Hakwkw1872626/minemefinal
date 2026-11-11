"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Ellipsis, Boxes, LayoutDashboard, Receipt, Shirt, Wallet, BarChart3, ShoppingCart, Store, UserRound, Users } from "lucide-react";
import { cx } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/client";
import { LogoutButton } from "@/components/logout-button";

export type NavEntry = { href: string; label: string; icon: "layout" | "store" | "users" | "user" | "shirt" | "boxes" | "cart" | "receipt" | "wallet" | "chart"; exact?: boolean };
const ICONS = { layout: LayoutDashboard, store: Store, users: Users, user: UserRound, shirt: Shirt, boxes: Boxes, cart: ShoppingCart, receipt: Receipt, wallet: Wallet, chart: BarChart3 };

/** Активный пункт переключается МГНОВЕННО по нажатию (не ждёт ответа сервера), сбрасывается когда страница открылась. */
function useActive() {
  const path = usePathname();
  const [pending, setPending] = useState<{ href: string; from: string } | null>(null);
  const cur = pending && pending.from === path ? pending.href : path;
  const match = (i: NavEntry) => (i.exact ? cur === i.href : cur === i.href || cur.startsWith(i.href + "/"));
  return Object.assign(match, { go: (href: string) => setPending(href === path ? null : { href, from: path }) });
}

export function SideNav({ items }: { items: NavEntry[] }) {
  const active = useActive();
  return (
    <nav className="flex flex-col gap-1">
      {items.map((i) => {
        const Icon = ICONS[i.icon]; const on = active(i);
        return (
          <Link key={i.href} href={i.href} prefetch onClick={() => active.go(i.href)} aria-current={on ? "page" : undefined}
            className={cx("flex h-11 items-center gap-3 rounded-xl px-3.5 text-[15px] font-semibold transition",
              on ? "bg-brand-soft text-brand" : "text-muted hover:bg-surface-2 hover:text-fg")}>
            <Icon size={19} />{i.label}
          </Link>
        );
      })}
    </nav>
  );
}

const MAX_BAR = 5; // если пунктов больше — 4 в панели + «Ещё»

export function BottomNav({ items }: { items: NavEntry[] }) {
  const active = useActive();
  const path = usePathname();
  const t = useTranslations("nav");
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [path]);

  const needMore = items.length > MAX_BAR;
  const bar = needMore ? items.slice(0, MAX_BAR - 1) : items;
  const rest = needMore ? items.slice(MAX_BAR - 1) : [];
  const restActive = rest.some(active);
  const cols = bar.length + (needMore ? 1 : 0);
  const tab = "flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition active:scale-95";

  return (
    <>
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <div className="grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}>
          {bar.map((i) => {
            const Icon = ICONS[i.icon]; const on = active(i);
            return (
              <Link key={i.href} href={i.href} prefetch onClick={() => active.go(i.href)} aria-current={on ? "page" : undefined} className={cx(tab, on ? "text-brand" : "text-muted")}>
                <span className={cx("flex h-7 w-12 items-center justify-center rounded-full transition", on && "bg-brand-soft")}><Icon size={20} /></span>
                <span className="max-w-full truncate px-1">{i.label}</span>
              </Link>
            );
          })}
          {needMore && (
            <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}
              className={cx(tab, restActive ? "text-brand" : "text-muted")}>
              <span className={cx("flex h-7 w-12 items-center justify-center rounded-full transition", restActive && "bg-brand-soft")}><Ellipsis size={20} /></span>
              <span className="max-w-full truncate px-1">{t("more")}</span>
            </button>
          )}
        </div>
      </nav>
      {needMore && (
        <Modal open={open} onClose={() => setOpen(false)} title={t("more")}>
          <div className="grid grid-cols-3 gap-2.5">
            {rest.map((i) => {
              const Icon = ICONS[i.icon]; const on = active(i);
              return (
                <Link key={i.href} href={i.href} prefetch onClick={() => { active.go(i.href); setOpen(false); }} aria-current={on ? "page" : undefined}
                  className={cx("flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-2xl p-2 text-center text-xs font-semibold transition active:scale-95",
                    on ? "bg-brand-soft text-brand" : "bg-surface-2 text-fg")}>
                  <Icon size={24} /><span className="max-w-full break-words leading-tight">{i.label}</span>
                </Link>
              );
            })}
          </div>
          <div className="mt-4"><LogoutButton variant="secondary" full /></div>
        </Modal>
      )}
    </>
  );
}
