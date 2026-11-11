import { randomBytes } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { DomainError } from "@/server/admin/mutations";
import type { Actor } from "@/server/staff/service";
import { isOwnPhotoUrl } from "@/server/storage";

type Tx = Prisma.TransactionClient;
type VariantIn = { sizeId: string; colorId: string; salePrice: number; quantity: number; unitCost: number };

const need = (a: Actor, perm: string) => { if (!a.perms.has(perm)) throw new DomainError("forbidden", 403); };
const audit = (tx: Tx, a: Actor, shopId: string, action: string, entity: string, entityId: string, after?: object) =>
  tx.auditLog.create({ data: { action, userId: a.userId, shopId, entity, entityId, ip: a.ip ?? null, after } });
const isUnique = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
const delSuffix = (id: string) => `~del~${id.slice(-6)}`;

async function assertRefs(shopId: string, categoryId: string | undefined, variants: { sizeId: string; colorId: string }[]) {
  if (categoryId && !(await db.category.findFirst({ where: { id: categoryId, shopId, deletedAt: null }, select: { id: true } }))) throw new DomainError("category_invalid", 400);
  const sizeIds = [...new Set(variants.map((v) => v.sizeId))], colorIds = [...new Set(variants.map((v) => v.colorId))];
  if (sizeIds.length && (await db.size.count({ where: { id: { in: sizeIds }, shopId, deletedAt: null } })) !== sizeIds.length) throw new DomainError("size_invalid", 400);
  if (colorIds.length && (await db.color.count({ where: { id: { in: colorIds }, shopId, deletedAt: null } })) !== colorIds.length) throw new DomainError("color_invalid", 400);
}

/** Приход партии: остаток варианта = сумма остатков партий (инвариант склада). */
async function receive(tx: Tx, a: Actor, shopId: string, variantId: string, quantity: number, unitCost: number, reason: string) {
  if (quantity <= 0) return;
  await tx.stockBatch.create({ data: { shopId, variantId, unitCost: BigInt(unitCost), qtyReceived: quantity, qtyRemaining: quantity } });
  await tx.stockMovement.create({ data: { shopId, variantId, type: "RECEIPT", qtyDelta: quantity, unitCost: BigInt(unitCost), reason, userId: a.userId } });
}

async function genSku(shopId: string) {
  for (let i = 0; i < 8; i++) {
    const sku = `KS-${randomBytes(3).toString("hex").toUpperCase()}`;
    if (!(await db.product.findUnique({ where: { shopId_sku: { shopId, sku } }, select: { id: true } }))) return sku;
  }
  throw new DomainError("server", 500);
}

const photoOk = (shopId: string, url?: string | null) => { if (url && !isOwnPhotoUrl(shopId, url)) throw new DomainError("photo_invalid", 400); };

export async function createProduct(a: Actor, shopId: string, input: {
  name: string; categoryId: string; sku?: string; brand?: string; gender: "BOY" | "GIRL" | "UNISEX"; ageGroup?: "NEWBORN" | "INFANT" | "TODDLER" | "PRESCHOOL" | "SCHOOL" | "TEEN";
  description?: string; photoUrl?: string; variants: VariantIn[];
}) {
  need(a, "products.create");
  await assertRefs(shopId, input.categoryId, input.variants);
  photoOk(shopId, input.photoUrl);
  // Количество и закупочная цена вводятся только при праве видеть закупку — иначе остатки не создаются.
  const canCost = a.perms.has("products.view_cost");
  const sku = input.sku ?? (await genSku(shopId));
  try {
    const product = await db.$transaction(async (tx) => {
      const p = await tx.product.create({
        data: { shopId, categoryId: input.categoryId, name: input.name, sku, brand: input.brand, gender: input.gender, ageGroup: input.ageGroup, description: input.description, photoUrl: input.photoUrl },
      });
      const created = await tx.productVariant.createManyAndReturn({
        data: input.variants.map((v) => ({ shopId, productId: p.id, sizeId: v.sizeId, colorId: v.colorId, salePrice: BigInt(v.salePrice), quantity: canCost ? v.quantity : 0 })),
      });
      for (const v of input.variants) {
        const row = created.find((c) => c.sizeId === v.sizeId && c.colorId === v.colorId)!;
        if (canCost) await receive(tx, a, shopId, row.id, v.quantity, v.unitCost, "initial");
      }
      await audit(tx, a, shopId, "product.create", "Product", p.id, { name: p.name, sku, variants: input.variants.length });
      return p;
    });
    return { productId: product.id, sku };
  } catch (e) {
    if (isUnique(e)) throw new DomainError("sku_taken", 409);
    throw e;
  }
}

export async function updateProduct(a: Actor, shopId: string, id: string, patch: {
  name?: string; categoryId?: string; sku?: string; brand?: string | null; gender?: "BOY" | "GIRL" | "UNISEX";
  ageGroup?: "NEWBORN" | "INFANT" | "TODDLER" | "PRESCHOOL" | "SCHOOL" | "TEEN" | null; description?: string | null; photoUrl?: string | null;
}) {
  need(a, "products.edit");
  const p = await db.product.findFirst({ where: { id, shopId, deletedAt: null } });
  if (!p) throw new DomainError("not_found", 404);
  await assertRefs(shopId, patch.categoryId, []);
  photoOk(shopId, patch.photoUrl);
  try {
    await db.$transaction(async (tx) => {
      await tx.product.update({ where: { id }, data: patch });
      await audit(tx, a, shopId, "product.update", "Product", id, patch);
    });
  } catch (e) {
    if (isUnique(e)) throw new DomainError("sku_taken", 409);
    throw e;
  }
}

/** Удаление мягкое: история продаж и движений сохраняется. Пока на складе есть остаток, удалять нельзя. */
export async function deleteProduct(a: Actor, shopId: string, id: string) {
  need(a, "products.delete");
  const p = await db.product.findFirst({ where: { id, shopId, deletedAt: null }, include: { variants: { where: { deletedAt: null }, select: { quantity: true } } } });
  if (!p) throw new DomainError("not_found", 404);
  if (p.variants.some((v) => v.quantity > 0)) throw new DomainError("product_has_stock", 409);
  await db.$transaction(async (tx) => {
    const now = new Date();
    await tx.productVariant.updateMany({ where: { productId: id, deletedAt: null }, data: { deletedAt: now } });
    await tx.product.update({ where: { id }, data: { deletedAt: now, sku: `${p.sku}${delSuffix(id)}` } });
    await audit(tx, a, shopId, "product.delete", "Product", id, { name: p.name });
  });
}

export async function addVariants(a: Actor, shopId: string, productId: string, variants: VariantIn[]) {
  need(a, "products.edit");
  const p = await db.product.findFirst({ where: { id: productId, shopId, deletedAt: null }, select: { id: true } });
  if (!p) throw new DomainError("not_found", 404);
  await assertRefs(shopId, undefined, variants);
  const canCost = a.perms.has("products.view_cost");
  const existing = await db.productVariant.findMany({ where: { productId } });
  const byKey = new Map(existing.map((v) => [`${v.sizeId}:${v.colorId}`, v]));
  if (variants.some((v) => { const e = byKey.get(`${v.sizeId}:${v.colorId}`); return e && !e.deletedAt; })) throw new DomainError("variant_exists", 409);
  await db.$transaction(async (tx) => {
    for (const v of variants) {
      const old = byKey.get(`${v.sizeId}:${v.colorId}`);
      const qty = canCost ? v.quantity : 0;
      const row = old
        ? await tx.productVariant.update({ where: { id: old.id }, data: { deletedAt: null, salePrice: BigInt(v.salePrice), quantity: qty } }) // возвращаем ранее удалённый вариант
        : await tx.productVariant.create({ data: { shopId, productId, sizeId: v.sizeId, colorId: v.colorId, salePrice: BigInt(v.salePrice), quantity: qty } });
      if (canCost) await receive(tx, a, shopId, row.id, v.quantity, v.unitCost, "initial");
    }
    await audit(tx, a, shopId, "product.add_variants", "Product", productId, { count: variants.length });
  });
}

async function loadVariant(shopId: string, productId: string, variantId: string) {
  const v = await db.productVariant.findFirst({ where: { id: variantId, productId, shopId, deletedAt: null } });
  if (!v) throw new DomainError("not_found", 404);
  return v;
}

export async function updateVariant(a: Actor, shopId: string, productId: string, variantId: string, patch: { salePrice?: number; lowStockAt?: number | null }) {
  need(a, "products.edit");
  await loadVariant(shopId, productId, variantId);
  await db.$transaction(async (tx) => {
    await tx.productVariant.update({ where: { id: variantId }, data: { salePrice: patch.salePrice === undefined ? undefined : BigInt(patch.salePrice), lowStockAt: patch.lowStockAt } });
    await audit(tx, a, shopId, "variant.update", "ProductVariant", variantId, patch);
  });
}

export async function deleteVariant(a: Actor, shopId: string, productId: string, variantId: string) {
  need(a, "products.delete");
  const v = await loadVariant(shopId, productId, variantId);
  if (v.quantity > 0) throw new DomainError("variant_has_stock", 409);
  await db.$transaction(async (tx) => {
    await tx.productVariant.update({ where: { id: variantId }, data: { deletedAt: new Date() } });
    await audit(tx, a, shopId, "variant.delete", "ProductVariant", variantId);
  });
}

// ── Справочники: категории, размеры, цвета (редактируемые, удаление мягкое) ──
export type DictKind = "categories" | "sizes" | "colors";

export async function createDict(a: Actor, shopId: string, kind: DictKind, d: Record<string, string | undefined>) {
  need(a, "products.edit");
  try {
    if (kind === "categories") {
      const sort = (await db.category.count({ where: { shopId } })) + 1;
      await db.category.create({ data: { shopId, name: d.name!, nameUz: d.nameUz ?? "", sort } });
    } else if (kind === "sizes") {
      const sort = (await db.size.count({ where: { shopId } })) + 1;
      await db.size.create({ data: { shopId, sizeGroup: d.sizeGroup as "CUSTOM", label: d.label!, labelUz: d.labelUz ?? "", sort } });
    } else await db.color.create({ data: { shopId, name: d.name!, nameUz: d.nameUz ?? "", hex: d.hex } });
    await db.auditLog.create({ data: { action: `${kind}.create`, userId: a.userId, shopId, entity: kind, ip: a.ip ?? null, after: d } });
  } catch (e) {
    if (isUnique(e)) throw new DomainError(kind === "categories" ? "category_exists" : kind === "sizes" ? "size_exists" : "color_exists", 409);
    throw e;
  }
}

export async function updateDict(a: Actor, shopId: string, kind: DictKind, id: string, d: Record<string, string | undefined>) {
  need(a, "products.edit");
  try {
    const where = { id, shopId, deletedAt: null };
    let n = 0;
    if (kind === "categories") n = (await db.category.updateMany({ where, data: { name: d.name, nameUz: d.nameUz ?? "" } })).count;
    else if (kind === "sizes") n = (await db.size.updateMany({ where, data: { sizeGroup: d.sizeGroup as "CUSTOM", label: d.label, labelUz: d.labelUz ?? "" } })).count;
    else n = (await db.color.updateMany({ where, data: { name: d.name, nameUz: d.nameUz ?? "", hex: d.hex } })).count;
    if (!n) throw new DomainError("not_found", 404);
    await db.auditLog.create({ data: { action: `${kind}.update`, userId: a.userId, shopId, entity: kind, entityId: id, ip: a.ip ?? null, after: d } });
  } catch (e) {
    if (isUnique(e)) throw new DomainError(kind === "categories" ? "category_exists" : kind === "sizes" ? "size_exists" : "color_exists", 409);
    throw e;
  }
}

export async function deleteDict(a: Actor, shopId: string, kind: DictKind, id: string) {
  need(a, "products.edit");
  const now = new Date();
  if (kind === "categories") {
    const c = await db.category.findFirst({ where: { id, shopId, deletedAt: null } });
    if (!c) throw new DomainError("not_found", 404);
    if (await db.product.count({ where: { categoryId: id, deletedAt: null } })) throw new DomainError("category_in_use", 409);
    await db.category.update({ where: { id }, data: { deletedAt: now, name: `${c.name}${delSuffix(id)}` } });
  } else if (kind === "sizes") {
    const s = await db.size.findFirst({ where: { id, shopId, deletedAt: null } });
    if (!s) throw new DomainError("not_found", 404);
    if (await db.productVariant.count({ where: { sizeId: id, deletedAt: null } })) throw new DomainError("size_in_use", 409);
    await db.size.update({ where: { id }, data: { deletedAt: now, label: `${s.label}${delSuffix(id)}` } });
  } else {
    const c = await db.color.findFirst({ where: { id, shopId, deletedAt: null } });
    if (!c) throw new DomainError("not_found", 404);
    if (await db.productVariant.count({ where: { colorId: id, deletedAt: null } })) throw new DomainError("color_in_use", 409);
    await db.color.update({ where: { id }, data: { deletedAt: now, name: `${c.name}${delSuffix(id)}` } });
  }
  await db.auditLog.create({ data: { action: `${kind}.delete`, userId: a.userId, shopId, entity: kind, entityId: id, ip: a.ip ?? null } });
}
