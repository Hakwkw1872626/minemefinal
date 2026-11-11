import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Card, EmptyState, PageHeader, linkBtn } from "@/components/ui/primitives";
import { ExpenseForm, DeleteExpenseButton } from "@/components/expenses/expense-actions";
import { SearchBox } from "@/components/search-box";
import { formatMoney } from "@/lib/money";
import { PERIODS, periodRange, type Period } from "@/lib/time";
import { EXPENSE_CATEGORIES, type ExpenseCat } from "@/server/expenses/schemas";
import { EXPENSES_LIMIT, listExpenses } from "@/server/expenses/queries";
import { shopPage } from "@/server/rbac/shop-page";

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ period?: string; cat?: string; q?: string }> }) {
  const { shopId, access } = await shopPage("expenses.view");
  const sp = await searchParams;
  const period: Period = PERIODS.includes(sp.period as Period) ? (sp.period as Period) : "month";
  const cat = EXPENSE_CATEGORIES.includes(sp.cat as ExpenseCat) ? (sp.cat as ExpenseCat) : undefined;
  const q = sp.q?.trim().slice(0, 80) || undefined;
  const [t, locale] = await Promise.all([getTranslations("expenses"), getLocale()]);
  const { from, to } = periodRange(period);
  const { items, total, count, byCategory } = await listExpenses(access, shopId, { from, to, category: cat, q });
  const m = (v: number) => formatMoney(v, locale);
  const canCreate = access.perms.has("expenses.create"), canEdit = access.perms.has("expenses.edit"), canDelete = access.perms.has("expenses.delete");
  const href = (o: { period?: string; cat?: string | null }) => {
    const p = new URLSearchParams({ period: o.period ?? period });
    const c = o.cat === undefined ? cat : o.cat; if (c) p.set("cat", c);
    if (q) p.set("q", q);
    return `/expenses?${p}`;
  };
  return (
    <>
      <PageHeader title={t("title")} subtitle={`${t("count")}: ${count}`} action={canCreate ? <ExpenseForm shopId={shopId} /> : undefined} />
      <div className="mb-3 flex flex-wrap gap-2">
        {PERIODS.map((p) => <Link key={p} href={href({ period: p })} className={linkBtn(p === period ? "primary" : "secondary", "sm")}>{t(`periods.${p}`)}</Link>)}
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        <Link href={href({ cat: null })} className={linkBtn(!cat ? "primary" : "secondary", "sm")}>{t("allCats")}</Link>
        {EXPENSE_CATEGORIES.map((c) => <Link key={c} href={href({ cat: c })} className={linkBtn(c === cat ? "primary" : "secondary", "sm")}>{t(`cats.${c}`)}</Link>)}
      </div>
      <div className="mb-4"><SearchBox placeholder={t("search")} /></div>
      <Card className="mb-4">
        <p className="text-sm text-muted">{t("total")}</p>
        <p className="num text-2xl font-bold">{m(total)}</p>
        {!cat && byCategory.length > 1 && (
          <div className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
            {byCategory.map((b) => <div key={b.category} className="flex justify-between gap-3"><span className="text-muted">{t(`cats.${b.category}`)}</span><span className="num">{m(b.amount)}</span></div>)}
          </div>
        )}
      </Card>
      {items.length === 0 ? <EmptyState title={t("empty")} hint={canCreate ? t("emptyHint") : undefined} /> : (
        <div className="space-y-2">
          {items.map((e) => (
            <Card key={e.id} className="flex items-center gap-2 p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{e.title}</p>
                <p className="truncate text-xs text-muted">{e.date} · {t(`cats.${e.category}`)} · {e.by}</p>
                {e.comment && <p className="truncate text-xs text-muted">{e.comment}</p>}
              </div>
              <span className="num font-bold">{m(e.amount)}</span>
              {canEdit && <ExpenseForm shopId={shopId} expense={e} />}
              {canDelete && <DeleteExpenseButton shopId={shopId} id={e.id} name={e.title} />}
            </Card>
          ))}
          {count > EXPENSES_LIMIT && <p className="text-center text-sm text-muted">{t("limit", { n: EXPENSES_LIMIT })}</p>}
        </div>
      )}
    </>
  );
}
