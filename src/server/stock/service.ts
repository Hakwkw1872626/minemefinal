import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { DomainError } from "@/server/admin/mutations";
import type { Actor } from "@/server/staff/service";

type Tx = Prisma.TransactionClient;
type OutType = "ADJUST_DOWN" | "WRITE_OFF" | "INVENTORY";
type InType = "RECEIPT" | "ADJUST_UP" | "INVENTORY";

const need = (a: Actor, perm: string) => { if (!a.perms.has(perm)) throw new DomainError("forbidden", 403); };
const audit = (tx: Tx, a: Actor, shopId: string, action: string, entity: string, entityId: string, after?: object) =>
  tx.auditLog.create({ data: { action, userId: a.userId, shopId, entity, entityId, ip: a.ip ?? null, after } });

/** Блокирует строку варианта (SELECT … FOR UPDATE): две одновременные операции над одним вариантом идут по очереди. */
async function lockVariant(tx: Tx, shopId: string, variantId: string) {
  const rows = await tx.$queryRaw<{ quantity: number }[]>(Prisma.sql`
    SELECT "quantity" FROM "ProductVariant" WHERE "id" = ${variantId} AND "shopId" = ${shopId} AND "deletedAt" IS NULL FOR UPDATE`);
  if (!rows.length) throw new DomainError("not_found", 404);
  return rows[0].quantity;
}

/** Приход: новая партия FIFO + движение + увеличение кэша остатка. */
async function addBatch(tx: Tx, a: Actor, shopId: string, variantId: string, quantity: number, unitCost: bigint, type: InType, reason?: string, ref?: { type: string; id: string }) {
  await tx.stockBatch.create({ data: { shopId, variantId, unitCost, qtyReceived: quantity, qtyRemaining: quantity } });
  await tx.stockMovement.create({ data: { shopId, variantId, type, qtyDelta: quantity, unitCost, reason, refType: ref?.type, refId: ref?.id, userId: a.userId } });
  await tx.productVariant.update({ where: { id: variantId }, data: { quantity: { increment: quantity } } });
}

/** Списание FIFO: из самых старых партий. На каждую затронутую партию — отдельное движение с её закупочной ценой (потери считаются точно). */
async function takeFifo(tx: Tx, a: Actor, shopId: string, variantId: string, quantity: number, type: OutType, reason?: string, ref?: { type: string; id: string }) {
  const have = await lockVariant(tx, shopId, variantId);
  if (have < quantity) throw new DomainError("insufficient_stock", 409);
  const batches = await tx.$queryRaw<{ id: string; unitCost: bigint; qtyRemaining: number }[]>(Prisma.sql`
    SELECT "id", "unitCost", "qtyRemaining" FROM "StockBatch"
    WHERE "variantId" = ${variantId} AND "shopId" = ${shopId} AND "qtyRemaining" > 0 ORDER BY "receivedAt", "id" FOR UPDATE`);
  let left = quantity, lost = 0n;
  for (const b of batches) {
    if (!left) break;
    const take = Math.min(left, b.qtyRemaining);
    await tx.stockBatch.update({ where: { id: b.id }, data: { qtyRemaining: { decrement: take } } });
    await tx.stockMovement.create({ data: { shopId, variantId, type, qtyDelta: -take, unitCost: b.unitCost, reason, refType: ref?.type, refId: ref?.id, userId: a.userId } });
    lost += BigInt(take) * b.unitCost; left -= take;
  }
  if (left) throw new DomainError("insufficient_stock", 409); // кэш расходится с партиями — откатываем всё
  await tx.productVariant.update({ where: { id: variantId }, data: { quantity: { decrement: quantity } } });
  return lost;
}

/** Цена для излишков (корректировка вверх, инвентаризация): закупка последней партии, иначе 0. */
async function lastCost(tx: Tx, variantId: string) {
  const b = await tx.stockBatch.findFirst({ where: { variantId }, orderBy: [{ receivedAt: "desc" }, { id: "desc" }], select: { unitCost: true } });
  return b?.unitCost ?? 0n;
}

export async function receiveStock(a: Actor, shopId: string, input: { items: { variantId: string; quantity: number; unitCost: number }[]; note?: string }) {
  need(a, "stock.adjust");
  need(a, "products.view_cost"); // закупочная цена вводится только при праве её видеть (как при создании товара)
  await db.$transaction(async (tx) => {
    for (const it of input.items) {
      await lockVariant(tx, shopId, it.variantId);
      await addBatch(tx, a, shopId, it.variantId, it.quantity, BigInt(it.unitCost), "RECEIPT", input.note);
    }
    await audit(tx, a, shopId, "stock.receipt", "ProductVariant", input.items[0].variantId, { items: input.items.length, pieces: input.items.reduce((s, i) => s + i.quantity, 0) });
  });
}

export async function adjustStock(a: Actor, shopId: string, input: { variantId: string; direction: "up" | "down"; quantity: number; reason: string }) {
  need(a, "stock.adjust");
  await db.$transaction(async (tx) => {
    if (input.direction === "up") {
      await lockVariant(tx, shopId, input.variantId);
      await addBatch(tx, a, shopId, input.variantId, input.quantity, await lastCost(tx, input.variantId), "ADJUST_UP", input.reason);
    } else await takeFifo(tx, a, shopId, input.variantId, input.quantity, "ADJUST_DOWN", input.reason);
    await audit(tx, a, shopId, "stock.adjust", "ProductVariant", input.variantId, input);
  });
}

export async function writeOffStock(a: Actor, shopId: string, input: { variantId: string; quantity: number; reason: string }) {
  need(a, "stock.writeoff");
  await db.$transaction(async (tx) => {
    const lost = await takeFifo(tx, a, shopId, input.variantId, input.quantity, "WRITE_OFF", input.reason);
    await audit(tx, a, shopId, "stock.writeoff", "ProductVariant", input.variantId, { ...input, lost: Number(lost) });
  });
}

// ── Инвентаризация: снимок остатков → подсчёт → закрытие применяет разницу ──
export async function createInventory(a: Actor, shopId: string, note?: string) {
  need(a, "stock.inventory");
  if (await db.inventory.findFirst({ where: { shopId, status: "OPEN" }, select: { id: true } })) throw new DomainError("inventory_open", 409);
  return db.$transaction(async (tx) => {
    const vars = await tx.productVariant.findMany({ where: { shopId, deletedAt: null, product: { deletedAt: null } }, select: { id: true, quantity: true } });
    if (!vars.length) throw new DomainError("inventory_empty", 400);
    const inv = await tx.inventory.create({ data: { shopId, note, createdBy: a.userId } });
    await tx.inventoryItem.createMany({ data: vars.map((v) => ({ inventoryId: inv.id, variantId: v.id, expectedQty: v.quantity })) });
    await audit(tx, a, shopId, "inventory.create", "Inventory", inv.id, { items: vars.length });
    return inv.id;
  });
}

async function openInventory(tx: Tx | typeof db, shopId: string, id: string) {
  const inv = await tx.inventory.findFirst({ where: { id, shopId } });
  if (!inv) throw new DomainError("not_found", 404);
  if (inv.status !== "OPEN") throw new DomainError("inventory_closed", 409);
  return inv;
}

export async function saveInventoryCounts(a: Actor, shopId: string, id: string, items: { variantId: string; countedQty: number | null }[]) {
  need(a, "stock.inventory");
  await openInventory(db, shopId, id);
  await db.$transaction(async (tx) => {
    for (const it of items) {
      const r = await tx.inventoryItem.updateMany({ where: { inventoryId: id, variantId: it.variantId }, data: { countedQty: it.countedQty } });
      if (!r.count) throw new DomainError("not_found", 404);
    }
  });
}

/** Закрытие: разница «посчитано − было на момент снимка» применяется к текущему остатку (продажи во время подсчёта не теряются). Непосчитанные позиции не трогаются. */
export async function closeInventory(a: Actor, shopId: string, id: string) {
  need(a, "stock.inventory");
  await openInventory(db, shopId, id);
  return db.$transaction(async (tx) => {
    // Закрываем атомарно: второе одновременное закрытие не пройдёт.
    const claimed = await tx.inventory.updateMany({ where: { id, shopId, status: "OPEN" }, data: { status: "CLOSED", closedAt: new Date() } });
    if (!claimed.count) throw new DomainError("inventory_closed", 409);
    const items = await tx.inventoryItem.findMany({ where: { inventoryId: id, countedQty: { not: null } } });
    let up = 0, down = 0;
    for (const it of items) {
      const delta = it.countedQty! - it.expectedQty;
      if (delta > 0) { await lockVariant(tx, shopId, it.variantId); await addBatch(tx, a, shopId, it.variantId, delta, await lastCost(tx, it.variantId), "INVENTORY", "inventory", { type: "Inventory", id }); up += delta; }
      else if (delta < 0) { await takeFifo(tx, a, shopId, it.variantId, -delta, "INVENTORY", "inventory", { type: "Inventory", id }); down += -delta; }
    }
    await audit(tx, a, shopId, "inventory.close", "Inventory", id, { counted: items.length, up, down });
    return { counted: items.length, up, down };
  });
}
