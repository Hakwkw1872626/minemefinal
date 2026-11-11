import Link from "next/link";
import { getTranslations } from "next-intl/server";

export async function StockTabs({ active, canInventory }: { active: "stock" | "history" | "inventory"; canInventory: boolean }) {
  const t = await getTranslations("stock");
  const items = [{ href: "/stock", key: "stock", label: t("tabStock") }, { href: "/stock/history", key: "history", label: t("tabHistory") }, ...(canInventory ? [{ href: "/stock/inventory", key: "inventory", label: t("tabInventory") }] : [])];
  return (
    <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
      {items.map((i) => (
        <Link key={i.key} href={i.href} className={`inline-flex h-10 shrink-0 items-center rounded-full px-4 text-sm font-semibold ${active === i.key ? "bg-brand text-white" : "bg-surface-2 text-muted"}`}>{i.label}</Link>
      ))}
    </div>
  );
}
