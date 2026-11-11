import Link from "next/link";
import { cx } from "./primitives";

/** Сегментный переключатель разделов на ссылках (работает без JS, состояние в URL). */
export function Tabs({ items }: { items: { href: string; label: string; active: boolean }[] }) {
  return (
    <div className="inline-flex rounded-xl bg-surface-2 p-1">
      {items.map((i) => (
        <Link key={i.href} href={i.href} aria-current={i.active ? "page" : undefined}
          className={cx("flex h-10 items-center rounded-lg px-4 text-sm font-semibold transition", i.active ? "bg-surface text-fg shadow-sm" : "text-muted")}>
          {i.label}
        </Link>
      ))}
    </div>
  );
}
