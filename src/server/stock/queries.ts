import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { DomainError } from "@/server/admin/mutations";
import type { ShopAccess } from "@/server/rbac/access";
import { MOVEMENT_TYPES } from "./schemas";

export const STOCK_PAGE = 30;
export const MOVES_PAGE = 40;
const need = (a: ShopAccess, p: string) => { if (!a.perms.has(p)) throw new DomainError("forbidden", 403); };
const pick = (uz: boolean, ru: string, u: string | null) => (uz && u ? u : ru);

/** Остатки по вариантам. Закупка/стоимость склада — только при products.view_cost (иначе даже не читаются из БД). */
export async function listStock(access: ShopAccess, shopId: string, f: { q?: string; filter?: string; page?: number; locale: string }) {
  need(access, "stock.view");
  const uz = f.locale === "uz", q = f.q?.trim();
  const canCost = access.perms.has("products.view_cost");
  const [shop, rows] = await Promise.all([
    db.shop.findUniqueOrThrow({ where: { id: shopId }, select: { lowStockThreshold: true } }),
    db.productVariant.findMany({
      where: {
        shopId, deletedAt: null, product: { deletedAt: null, ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }, { brand: { contains: q, mode: "insensitive" } }] } : {}) },
      },
      include: { product: { select: { id: true, name: true, sku: true } }, size: { select: { label: true, labelUz: true } }, color: { select: { name: true, nameUz: true } } },
      orderBy: [{ product: { name: "asc" } }, { color: { name: "asc" } }, { size: { sort: "asc" } }],
    }),
  ]);
  const costs = new Map<string, number>();
  if (canCost && rows.length) {
    const ids = rows.map((r) => r.id);
    const sums = await db.$queryRaw<{ variantId: string; v: bigint }[]>(Prisma.sql`
      SELECT "variantId", COALESCE(SUM("qtyRemaining" * "unitCost"), 0)::bigint AS v FROM "StockBatch" WHERE "shopId" = ${shopId} AND "variantId" = ANY(${ids}) GROUP BY "variantId"`);
    sums.forEach((s) => costs.set(s.variantId, Number(s.v)));
  }
  const all = rows.map((v) => {
    const limit = v.lowStockAt ?? shop.lowStockThreshold;
    return {
      id: v.id, productId: v.product.id, name: v.product.name, sku: v.product.sku, quantity: v.quantity,
      color: pick(uz, v.color.name, v.color.nameUz), size: pick(uz, v.size.label, v.size.labelUz),
      status: v.quantity === 0 ? ("out" as const) : v.quantity <= limit ? ("low" as const) : ("ok" as const),
      value: canCost ? (costs.get(v.id) ?? 0) : (undefined as number | undefined),
    };
  });
  const summary = {
    pieces: all.reduce((s, v) => s + v.quantity, 0),
    low: all.filter((v) => v.status === "low").length, out: all.filter((v) => v.status === "out").length,
    value: canCost ? all.reduce((s, v) => s + (v.value ?? 0), 0) : (undefined as number | undefined),
  };
  const filtered = f.filter === "low" ? all.filter((v) => v.status === "low") : f.filter === "out" ? all.filter((v) => v.status === "out") : all;
  const page = Math.max(1, f.page ?? 1);
  return { items: filtered.slice((page - 1) * STOCK_PAGE, page * STOCK_PAGE), total: filtered.length, page, pages: Math.max(1, Math.ceil(filtered.length / STOCK_PAGE)), summary, canCost };
}

/** История движений. Закупочная цена — только при products.view_cost. */
export async function listMovements(access: ShopAccess, shopId: string, f: { type?: string; page?: number; locale: string }) {
  need(access, "stock.view");
  const uz = f.locale === "uz", canCost = access.perms.has("products.view_cost");
  const type = (MOVEMENT_TYPES as readonly string[]).includes(f.type ?? "") ? (f.type as (typeof MOVEMENT_TYPES)[number]) : undefined;
  const where: Prisma.StockMovementWhereInput = { shopId, ...(type ? { type } : {}) };
  const page = Math.max(1, f.page ?? 1);
  const [total, rows] = await Promise.all([
    db.stockMovement.count({ where }),
    db.stockMovement.findMany({
      where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * MOVES_PAGE, take: MOVES_PAGE,
      include: { variant: { select: { product: { select: { name: true } }, size: { select: { label: true, labelUz: true } }, color: { select: { name: true, nameUz: true } } } }, user: { select: { fullName: true } } },
    }),
  ]);
  return {
    total, page, pages: Math.max(1, Math.ceil(total / MOVES_PAGE)), canCost,
    items: rows.map((m) => ({
      id: m.id, type: m.type, qtyDelta: m.qtyDelta, reason: m.reason, createdAt: m.createdAt.toISOString(), user: m.user.fullName,
      name: m.variant.product.name, color: pick(uz, m.variant.color.name, m.variant.color.nameUz), size: pick(uz, m.variant.size.label, m.variant.size.labelUz),
      unitCost: canCost && m.unitCost !== null ? Number(m.unitCost) : (undefined as number | undefined),
    })),
  };
}

export async function listInventories(access: ShopAccess, shopId: string) {
  need(access, "stock.inventory");
  const rows = await db.inventory.findMany({ where: { shopId }, orderBy: { createdAt: "desc" }, take: 30, include: { _count: { select: { items: true } } } });
  const counted = await db.inventoryItem.groupBy({ by: ["inventoryId"], where: { inventoryId: { in: rows.map((r) => r.id) }, countedQty: { not: null } }, _count: true });
  const cm = new Map(counted.map((c) => [c.inventoryId, c._count]));
  return rows.map((r) => ({ id: r.id, status: r.status, note: r.note, createdAt: r.createdAt.toISOString(), closedAt: r.closedAt?.toISOString() ?? null, total: r._count.items, counted: cm.get(r.id) ?? 0 }));
}

export async function getInventory(access: ShopAccess, shopId: string, id: string, locale: string) {
  need(access, "stock.inventory");
  const uz = locale === "uz";
  const inv = await db.inventory.findFirst({
    where: { id, shopId },
    include: { items: { include: { variant: { select: { product: { select: { name: true } }, size: { select: { label: true, labelUz: true, sort: true } }, color: { select: { name: true, nameUz: true } } } } } } },
  });
  if (!inv) return null;
  const items = inv.items
    .map((i) => ({ variantId: i.variantId, expectedQty: i.expectedQty, countedQty: i.countedQty, name: i.variant.product.name, color: pick(uz, i.variant.color.name, i.variant.color.nameUz), size: pick(uz, i.variant.size.label, i.variant.size.labelUz), sort: i.variant.size.sort }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.color.localeCompare(b.color) || a.sort - b.sort);
  return { id: inv.id, status: inv.status, note: inv.note, createdAt: inv.createdAt.toISOString(), closedAt: inv.closedAt?.toISOString() ?? null, items };
}
