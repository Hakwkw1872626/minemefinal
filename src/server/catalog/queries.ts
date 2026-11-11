import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { DomainError } from "@/server/admin/mutations";
import type { ShopAccess } from "@/server/rbac/access";

export const PAGE_SIZE = 24;
const need = (a: ShopAccess, p: string) => { if (!a.perms.has(p)) throw new DomainError("forbidden", 403); };

export async function getRefs(access: ShopAccess, shopId: string) {
  need(access, "products.view");
  const [categories, sizes, colors] = await Promise.all([
    db.category.findMany({ where: { shopId, deletedAt: null }, orderBy: [{ sort: "asc" }, { name: "asc" }], select: { id: true, name: true, nameUz: true } }),
    db.size.findMany({ where: { shopId, deletedAt: null }, orderBy: { sort: "asc" }, select: { id: true, sizeGroup: true, label: true, labelUz: true } }),
    db.color.findMany({ where: { shopId, deletedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true, nameUz: true, hex: true } }),
  ]);
  return { categories, sizes, colors };
}

export async function listProducts(access: ShopAccess, shopId: string, f: { q?: string; categoryId?: string; gender?: string; page?: number }) {
  need(access, "products.view");
  const q = f.q?.trim();
  const where: Prisma.ProductWhereInput = {
    shopId, deletedAt: null,
    ...(f.categoryId ? { categoryId: f.categoryId } : {}),
    ...(f.gender === "BOY" || f.gender === "GIRL" || f.gender === "UNISEX" ? { gender: f.gender } : {}),
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }, { brand: { contains: q, mode: "insensitive" } }] } : {}),
  };
  const page = Math.max(1, f.page ?? 1);
  const [total, shop, rows] = await Promise.all([
    db.product.count({ where }),
    db.shop.findUniqueOrThrow({ where: { id: shopId }, select: { lowStockThreshold: true } }),
    db.product.findMany({
      where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE,
      include: { category: { select: { name: true, nameUz: true } }, variants: { where: { deletedAt: null }, select: { quantity: true, salePrice: true, lowStockAt: true } } },
    }),
  ]);
  const items = rows.map((p) => {
    const prices = p.variants.map((v) => Number(v.salePrice));
    return {
      id: p.id, name: p.name, sku: p.sku, brand: p.brand, gender: p.gender, photoUrl: p.photoUrl, category: p.category,
      variants: p.variants.length, totalQty: p.variants.reduce((s, v) => s + v.quantity, 0),
      minPrice: prices.length ? Math.min(...prices) : 0, maxPrice: prices.length ? Math.max(...prices) : 0,
      lowVariants: p.variants.filter((v) => v.quantity > 0 && v.quantity <= (v.lowStockAt ?? shop.lowStockThreshold)).length,
    };
  });
  return { items, total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

/** Закупочная стоимость возвращается ТОЛЬКО при праве products.view_cost: без него она даже не запрашивается из БД. */
export async function getProduct(access: ShopAccess, shopId: string, id: string) {
  need(access, "products.view");
  const p = await db.product.findFirst({
    where: { id, shopId, deletedAt: null },
    include: {
      category: { select: { id: true, name: true, nameUz: true } },
      variants: { where: { deletedAt: null }, include: { size: true, color: true }, orderBy: [{ color: { name: "asc" } }, { size: { sort: "asc" } }] },
    },
  });
  if (!p) return null;
  const canCost = access.perms.has("products.view_cost");
  const shop = await db.shop.findUniqueOrThrow({ where: { id: shopId }, select: { lowStockThreshold: true } });
  const costs = new Map<string, number>();
  if (canCost && p.variants.length) {
    const ids = p.variants.map((v) => v.id);
    const rows = await db.$queryRaw<{ variantId: string; v: bigint }[]>(Prisma.sql`
      SELECT "variantId", COALESCE(SUM("qtyRemaining" * "unitCost"), 0)::bigint AS v FROM "StockBatch" WHERE "variantId" = ANY(${ids}) GROUP BY "variantId"`);
    rows.forEach((r) => costs.set(r.variantId, Number(r.v)));
  }
  return {
    id: p.id, name: p.name, sku: p.sku, brand: p.brand, gender: p.gender, ageGroup: p.ageGroup, description: p.description, photoUrl: p.photoUrl,
    categoryId: p.categoryId, category: p.category, canCost, lowStockThreshold: shop.lowStockThreshold,
    variants: p.variants.map((v) => ({
      id: v.id, sizeId: v.sizeId, colorId: v.colorId, quantity: v.quantity, salePrice: Number(v.salePrice), lowStockAt: v.lowStockAt,
      size: { label: v.size.label, labelUz: v.size.labelUz, group: v.size.sizeGroup }, color: { name: v.color.name, nameUz: v.color.nameUz, hex: v.color.hex },
      ...(canCost ? { avgCost: v.quantity > 0 ? Math.round((costs.get(v.id) ?? 0) / v.quantity) : null } : {}),
    })),
  };
}
