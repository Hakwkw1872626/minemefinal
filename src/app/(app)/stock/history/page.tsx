import Link from "next/link";
import { History } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge, Card, EmptyState, PageHeader, linkBtn } from "@/components/ui/primitives";
import { StockTabs } from "@/components/stock/stock-tabs";
import { formatMoney } from "@/lib/money";
import { listMovements } from "@/server/stock/queries";
import { MOVEMENT_TYPES } from "@/server/stock/schemas";
import { shopPage } from "@/server/rbac/shop-page";

type SP = { type?: string; page?: string };
const TONE = { RECEIPT: "success", ADJUST_UP: "success", RETURN: "success", ADJUST_DOWN: "warning", INVENTORY: "brand", SALE: "neutral", WRITE_OFF: "danger" } as const;

export default async function HistoryPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { shopId, access } = await shopPage("stock.view");
  const sp = await searchParams;
  const [t, tm, locale] = await Promise.all([getTranslations("stock"), getTranslations("stock.types"), getLocale()]);
  const data = await listMovements(access, shopId, { type: sp.type, page: Number(sp.page) || 1, locale });
  const href = (patch: Record<string, string | undefined>) => { const n = new URLSearchParams(); const m = { ...sp, ...patch }; for (const [k, v] of Object.entries(m)) if (v) n.set(k, v); const s = n.toString(); return s ? `/stock/history?${s}` : "/stock/history"; };
  const fmt = new Intl.DateTimeFormat(locale === "uz" ? "uz-UZ" : "ru-RU", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Tashkent" });

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("historyTotal", { count: data.total })} />
      <StockTabs active="history" canInventory={access.perms.has("stock.inventory")} />
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        {[undefined, ...MOVEMENT_TYPES].map((k) => <Link key={k ?? "all"} href={href({ type: k, page: undefined })} className={`inline-flex h-9 shrink-0 items-center rounded-full border px-3.5 text-sm font-semibold ${sp.type === k ? "border-brand bg-brand-soft text-brand" : "border-line text-muted"}`}>{k ? tm(k) : t("filterAll")}</Link>)}
      </div>
      {data.items.length === 0 ? <EmptyState icon={<History size={26} />} title={t("historyEmpty")} /> : (
        <div className="space-y-2">
          {data.items.map((m) => (
            <Card key={m.id} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="truncate font-semibold">{m.name}</p>
                <p className="truncate text-xs text-muted">{m.color} · {m.size}{m.reason && m.reason !== "initial" && m.reason !== "inventory" ? ` · ${m.reason}` : ""}</p>
                <p className="truncate text-xs text-muted">{fmt.format(new Date(m.createdAt))} · {m.user}{m.unitCost !== undefined ? ` · ${formatMoney(m.unitCost, locale)}` : ""}</p>
              </div>
              <div className="flex flex-col items-end gap-1"><Badge tone={TONE[m.type]}>{tm(m.type)}</Badge><span className={`num text-lg font-bold ${m.qtyDelta > 0 ? "text-success" : "text-danger"}`}>{m.qtyDelta > 0 ? `+${m.qtyDelta}` : m.qtyDelta}</span></div>
            </Card>
          ))}
        </div>
      )}
      {data.pages > 1 && (
        <nav className="mt-5 flex items-center justify-between gap-3">
          {data.page > 1 ? <Link href={href({ page: String(data.page - 1) })} className={linkBtn("secondary", "sm")}>{t("prev")}</Link> : <span />}
          <span className="text-sm text-muted">{t("pageOf", { page: data.page, pages: data.pages })}</span>
          {data.page < data.pages ? <Link href={href({ page: String(data.page + 1) })} className={linkBtn("secondary", "sm")}>{t("next")}</Link> : <span />}
        </nav>
      )}
    </>
  );
}
