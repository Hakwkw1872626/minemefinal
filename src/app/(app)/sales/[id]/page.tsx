import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge, Card, PageHeader } from "@/components/ui/primitives";
import { RefundButton } from "@/components/pos/refund-button";
import { formatMoney } from "@/lib/money";
import { getSale } from "@/server/sales/queries";
import { shopPage } from "@/server/rbac/shop-page";

export default async function SalePage({ params }: { params: Promise<{ id: string }> }) {
  const { shopId, access } = await shopPage("sales.view");
  const { id } = await params;
  const [t, locale] = await Promise.all([getTranslations("sales"), getLocale()]);
  const s = await getSale(access, shopId, id);
  if (!s) notFound();
  const money = (n: number) => formatMoney(n, locale);
  const when = new Intl.DateTimeFormat(locale === "uz" ? "uz-UZ" : "ru-RU", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tashkent" }).format(new Date(s.createdAt));
  return (
    <>
      <PageHeader title={`№ ${s.number}`} subtitle={`${when} · ${s.seller} · ${t(`methods.${s.method}`)}`} action={s.status !== "COMPLETED" ? <Badge tone={s.status === "RETURNED" ? "danger" : "warning"}>{t(`status.${s.status}`)}</Badge> : undefined} />
      <Card className="mb-4 space-y-3">
        {s.items.map((i) => (
          <div key={i.id} className="flex items-start justify-between gap-3">
            <div className="min-w-0"><p className="truncate font-semibold">{i.name}</p><p className="text-xs text-muted">{i.color} · {i.size} · {i.qty} × {money(i.unitPrice)}{i.discount ? ` · −${money(i.discount)}` : ""}{i.qtyReturned ? ` · ${t("returnedQty", { n: i.qtyReturned })}` : ""}</p></div>
            <span className="num shrink-0 font-bold">{money(i.lineTotal)}</span>
          </div>
        ))}
        <div className="space-y-1 border-t border-line pt-3 text-sm">
          {s.discountTotal > 0 && <div className="flex justify-between text-muted"><span>{t("discount")}</span><span className="num">−{money(s.discountTotal)}</span></div>}
          <div className="flex justify-between text-lg font-bold"><span>{t("total")}</span><span className="num">{money(s.total)}</span></div>
          {s.cogsTotal !== undefined && <div className="flex justify-between text-muted"><span>{t("cogs")}</span><span className="num">{money(s.cogsTotal)}</span></div>}
        </div>
      </Card>
      {(s.customer || s.note) && <Card className="mb-4 text-sm">{s.customer && <p>{s.customer.name}{s.customer.phone ? ` · ${s.customer.phone}` : ""}</p>}{s.note && <p className="text-muted">{s.note}</p>}</Card>}
      {s.returns.length > 0 && <Card className="mb-4 space-y-1 text-sm">{s.returns.map((r) => <div key={r.id} className="flex justify-between"><span>{t("refundRow")}{r.restock ? "" : ` · ${t("defect")}`}{r.reason ? ` · ${r.reason}` : ""}</span><span className="num">−{money(r.refund)}</span></div>)}</Card>}
      {access.perms.has("sales.refund") && <RefundButton shopId={shopId} saleId={s.id} items={s.items} />}
    </>
  );
}
