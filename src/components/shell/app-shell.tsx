import { Avatar } from "@/components/ui/primitives";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { LogoutButton } from "@/components/logout-button";
import { BottomNav, SideNav, type NavEntry } from "./nav";

export function Brand({ context }: { context?: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/logo.png" alt="MineMe" width={40} height={40} className="h-10 w-10 shrink-0 rounded-full shadow-sm" />
      <div className="min-w-0 leading-tight">
        <p className="text-[15px] font-bold tracking-tight">MineMe</p>
        {context && <p className="truncate text-xs text-muted">{context}</p>}
      </div>
    </div>
  );
}

export function AppShell({ items, context, userName, roleLabel, theme, children }:
  { items: NavEntry[]; context: string; userName: string; roleLabel: string; theme: "light" | "dark"; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[272px_minmax(0,1fr)]">
      {/* Компьютер / планшет: боковое меню */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r border-line bg-surface p-5 lg:flex">
        <Brand context={context} />
        <SideNav items={items} />
        <div className="mt-auto space-y-3">
          <div className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3">
            <Avatar name={userName} />
            <div className="min-w-0"><p className="truncate text-sm font-semibold">{userName}</p><p className="truncate text-xs text-muted">{roleLabel}</p></div>
          </div>
          <LogoutButton variant="ghost" full />
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-line bg-bg/85 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-xl lg:px-8">
          <div className="lg:hidden"><Brand context={context} /></div>
          <div className="hidden lg:block" />
          <div className="flex items-center gap-2"><ThemeToggle initial={theme} /><LanguageSwitcher /></div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 lg:px-8 lg:pb-10 lg:pt-8">{children}</main>
      </div>

      {/* Телефон: нижняя навигация */}
      <BottomNav items={items} />
    </div>
  );
}
