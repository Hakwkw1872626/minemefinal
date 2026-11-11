import { db } from "@/server/db";
import { DomainError } from "@/server/admin/mutations";
import type { ShopAccess } from "@/server/rbac/access";

export const SALES_PAGE = 30;
const need = (a: ShopAccess, p: string) => { if (!a.perms.has(p)) throw new DomainError("forbidden", 403); };
const pick = (uz: boolean, ru: string, u: string | null) => (uz && u ? u : ru);

/** Каталог для кассы: только варианты в наличии. Закупочная цена не читается вообще. */
export const POS_LIMIT = 60;

/** Поиск и выдача делаются в БД: возвращается не больше POS_LIMIT вариантов (каждое слово запроса должно встретиться в названии, артикуле, бренде, цвете или размере). */
export async function posCatalog(access: ShopAccess, shopId: string, locale: string, q = "") {
  need(access, "sales.create");
  const uz = locale === "uz";
  const has = (contains: string) => ({ contains, mode: "insensitive" as const });
  const tokens = q.trim().split(/\s+/).filter(Boolean).slice(0, 5);
  const rows = await db.productVariant.findMany({
    where: {
      shopId, deletedAt: null, quantity: { gt: 0 }, product: { deletedAt: null },
      ...(tokens.length ? { AND: tokens.map((s) => ({ OR: [
        { product: { name: has(s) } }, { product: { sku: has(s) } }, { product: { brand: has(s) } },
        { color: { name: has(s) } }, { color: { nameUz: has(s) } }, { size: { label: has(s) } }, { size: { labelUz: has(s) } },
      ] })) } : {}),
    },
    select: {
      id: true, quantity: true, salePrice: true,
      product: { select: { id: true, name: true, sku: true, brand: true, photoUrl: true } },
      size: { select: { label: true, labelUz: true } }, color: { select: { name: true, nameUz: true, hex: true } },
    },
    orderBy: [{ product: { name: "asc" } }, { color: { name: "asc" } }, { size: { sort: "asc" } }],
    take: POS_LIMIT,
  });
  return rows.map((v) => ({
    id: v.id, productId: v.product.id, name: v.product.name, sku: v.product.sku, brand: v.product.brand, photoUrl: v.product.photoUrl,
    color: pick(uz, v.color.name, v.color.nameUz), hex: v.color.hex, size: pick(uz, v.size.label, v.size.labelUz),
    price: Number(v.salePrice), quantity: v.quantity,
  }));
}

/** Список продаж. Без sales.view_all сотрудник видит только свои. Себестоимость/прибыль — только при reports.view_profit. */
export async function listSales(access: ShopAccess, shopId: string, f: { page?: number; q?: string }) {
  need(access, "sales.view");
  const all = access.perms.has("sales.view_all");
  const num = f.q && /^\d{1,9}$/.test(f.q.trim()) ? Number(f.q.trim()) : null;
  const where = { shopId, ...(all ? {} : { sellerId: access.userId }), ...(num ? { number: num } : {}) };
  const page = Math.max(1, f.page ?? 1);
  const [total, rows] = await Promise.all([
    db.sale.count({ where }),
    db.sale.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * SALES_PAGE, take: SALES_PAGE, include: { seller: { select: { fullName: true } }, _count: { select: { items: true } } } }),
  ]);
  return {
    page, pages: Math.max(1, Math.ceil(total / SALES_PAGE)),
    items: rows.map((s) => ({ id: s.id, number: s.number, total: Number(s.total), status: s.status, method: s.paymentMethod, createdAt: s.createdAt.toISOString(), seller: s.seller.fullName, lines: s._count.items })),
  };
}

export async function getSale(access: ShopAccess, shopId: string, id: string) {
  need(access, "sales.view");
  const canProfit = access.perms.has("reports.view_profit");
  const s = await db.sale.findFirst({
    where: { id, shopId, ...(access.perms.has("sales.view_all") ? {} : { sellerId: access.userId }) },
    include: { items: true, seller: { select: { fullName: true } }, customer: { select: { name: true, phone: true } }, returns: { select: { id: true, refundTotal: true, restock: true, reason: true, createdAt: true } } },
  });
  if (!s) return null;
  return {
    id: s.id, number: s.number, status: s.status, method: s.paymentMethod, createdAt: s.createdAt.toISOString(), seller: s.seller.fullName, customer: s.customer, note: s.note,
    subtotal: Number(s.subtotal), discountTotal: Number(s.discountTotal), total: Number(s.total),
    ...(canProfit ? { cogsTotal: Number(s.cogsTotal) } : {}),
    items: s.items.map((i) => ({ id: i.id, name: i.productName, color: i.colorName, size: i.sizeLabel, qty: i.qty, qtyReturned: i.qtyReturned, unitPrice: Number(i.unitPrice), discount: Number(i.discount), lineTotal: Number(i.lineTotal) })),
    returns: s.returns.map((r) => ({ id: r.id, refund: Number(r.refundTotal), restock: r.restock, reason: r.reason, createdAt: r.createdAt.toISOString() })),
  };
}
