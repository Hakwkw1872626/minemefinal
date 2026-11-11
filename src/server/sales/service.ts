import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { DomainError } from "@/server/admin/mutations";
import type { Actor } from "@/server/staff/service";

type Tx = Prisma.TransactionClient;
const need = (a: Actor, perm: string) => { if (!a.perms.has(perm)) throw new DomainError("forbidden", 403); };
const audit = (tx: Tx, a: Actor, shopId: string, action: string, entity: string, entityId: string, after?: object) =>
  tx.auditLog.create({ data: { action, userId: a.userId, shopId, entity, entityId, ip: a.ip ?? null, after } });

type SaleInput = {
  idempotencyKey: string; paymentMethod: "CASH" | "CARD" | "TRANSFER" | "OTHER";
  items: { variantId: string; qty: number; discount: number }[];
  note?: string; customerName?: string; customerPhone?: string;
};

/**
 * Атомарная продажа (одна транзакция):
 * идемпотентность → блокировка вариантов (в одном порядке, без взаимных блокировок) → проверка остатка →
 * списание FIFO по партиям → SaleItem/SaleItemBatch/StockMovement → номер → аудит.
 * Цена берётся из БД, а не от клиента. Скидка — только при праве sales.discount.
 */
export async function createSale(a: Actor, shopId: string, input: SaleInput) {
  need(a, "sales.create");
  if (input.items.some((i) => i.discount > 0)) need(a, "sales.discount");

  const existing = await db.sale.findUnique({ where: { idempotencyKey: input.idempotencyKey }, select: { id: true, shopId: true, number: true, total: true } });
  if (existing) {
    if (existing.shopId !== shopId) throw new DomainError("forbidden", 403);
    return { id: existing.id, number: existing.number, total: Number(existing.total), duplicate: true };
  }

  try {
    return await db.$transaction(async (tx) => {
      const ids = [...input.items.map((i) => i.variantId)].sort();
      // Блокировка в фиксированном порядке: две продажи одного и того же варианта идут по очереди.
      const locked = await tx.$queryRaw<{ id: string; quantity: number; salePrice: bigint }[]>(Prisma.sql`
        SELECT "id", "quantity", "salePrice" FROM "ProductVariant"
        WHERE "id" IN (${Prisma.join(ids)}) AND "shopId" = ${shopId} AND "deletedAt" IS NULL ORDER BY "id" FOR UPDATE`);
      if (locked.length !== ids.length) throw new DomainError("not_found", 404);
      const lockMap = new Map(locked.map((r) => [r.id, r]));

      const meta = await tx.productVariant.findMany({
        where: { id: { in: ids }, shopId, product: { deletedAt: null } },
        include: { product: { select: { name: true, category: { select: { name: true } } } }, size: { select: { label: true } }, color: { select: { name: true } } },
      });
      if (meta.length !== ids.length) throw new DomainError("not_found", 404);
      const metaMap = new Map(meta.map((m) => [m.id, m]));

      let customerId: string | null = null;
      if (input.customerName || input.customerPhone) {
        const phone = input.customerPhone ?? null;
        const found = phone ? await tx.customer.findFirst({ where: { shopId, phone, deletedAt: null }, select: { id: true } }) : null;
        customerId = found?.id ?? (await tx.customer.create({ data: { shopId, name: input.customerName ?? phone ?? "—", phone } })).id;
      }

      const lines: { variantId: string; qty: number; unitPrice: bigint; discount: bigint; lineTotal: bigint; cogs: bigint; parts: { batchId: string; qty: number; unitCost: bigint }[] }[] = [];
      for (const it of input.items) {
        const v = lockMap.get(it.variantId)!;
        if (v.quantity < it.qty) throw new DomainError("insufficient_stock", 409);
        const unitPrice = v.salePrice;
        const gross = unitPrice * BigInt(it.qty);
        const discount = BigInt(it.discount);
        if (discount > gross) throw new DomainError("discount_too_large", 400);

        const batches = await tx.$queryRaw<{ id: string; unitCost: bigint; qtyRemaining: number }[]>(Prisma.sql`
          SELECT "id", "unitCost", "qtyRemaining" FROM "StockBatch"
          WHERE "variantId" = ${it.variantId} AND "shopId" = ${shopId} AND "qtyRemaining" > 0 ORDER BY "receivedAt", "id" FOR UPDATE`);
        let left = it.qty, cogs = 0n;
        const parts: { batchId: string; qty: number; unitCost: bigint }[] = [];
        for (const b of batches) {
          if (!left) break;
          const take = Math.min(left, b.qtyRemaining);
          await tx.stockBatch.update({ where: { id: b.id }, data: { qtyRemaining: { decrement: take } } });
          parts.push({ batchId: b.id, qty: take, unitCost: b.unitCost });
          cogs += BigInt(take) * b.unitCost; left -= take;
        }
        if (left) throw new DomainError("insufficient_stock", 409);
        await tx.productVariant.update({ where: { id: it.variantId }, data: { quantity: { decrement: it.qty } } });
        lines.push({ variantId: it.variantId, qty: it.qty, unitPrice, discount, lineTotal: gross - discount, cogs, parts });
      }

      const subtotal = lines.reduce((s, l) => s + l.unitPrice * BigInt(l.qty), 0n);
      const discountTotal = lines.reduce((s, l) => s + l.discount, 0n);
      const total = subtotal - discountTotal;
      const cogsTotal = lines.reduce((s, l) => s + l.cogs, 0n);

      const shop = await tx.shop.update({ where: { id: shopId }, data: { saleSeq: { increment: 1 } }, select: { saleSeq: true } });
      const sale = await tx.sale.create({
        data: {
          shopId, number: shop.saleSeq, sellerId: a.userId, paymentMethod: input.paymentMethod, subtotal, discountTotal, total, cogsTotal,
          idempotencyKey: input.idempotencyKey, note: input.note, customerId,
        },
      });
      for (const l of lines) {
        const m = metaMap.get(l.variantId)!;
        const item = await tx.saleItem.create({
          data: {
            saleId: sale.id, variantId: l.variantId, qty: l.qty, unitPrice: l.unitPrice, discount: l.discount, lineTotal: l.lineTotal, cogs: l.cogs,
            productName: m.product.name, sizeLabel: m.size.label, colorName: m.color.name, categoryName: m.product.category.name,
          },
        });
        await tx.saleItemBatch.createMany({ data: l.parts.map((p) => ({ saleItemId: item.id, batchId: p.batchId, qty: p.qty, unitCost: p.unitCost })) });
        for (const p of l.parts) {
          await tx.stockMovement.create({ data: { shopId, variantId: l.variantId, type: "SALE", qtyDelta: -p.qty, unitCost: p.unitCost, refType: "Sale", refId: sale.id, userId: a.userId } });
        }
      }
      await audit(tx, a, shopId, "sale.create", "Sale", sale.id, { number: sale.number, total: Number(total), items: lines.length });
      return { id: sale.id, number: sale.number, total: Number(total), duplicate: false };
    }, { timeout: 20_000 });
  } catch (e) {
    // Двойное нажатие, пришедшее одновременно: уникальный ключ отклонил вторую транзакцию — отдаём уже созданную продажу.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const s = await db.sale.findUnique({ where: { idempotencyKey: input.idempotencyKey }, select: { id: true, shopId: true, number: true, total: true } });
      if (s && s.shopId === shopId) return { id: s.id, number: s.number, total: Number(s.total), duplicate: true };
    }
    throw e;
  }
}

/**
 * Возврат: refund = сумма строки пропорционально (с учётом скидки). restock=true — товар возвращается в ТЕ ЖЕ партии
 * (по SaleItemBatch, с последних списанных) и cogsReturned уменьшает себестоимость; брак на склад не идёт и себестоимость не возвращает.
 */
export async function refundSale(a: Actor, shopId: string, saleId: string, input: { items: { saleItemId: string; qty: number }[]; restock: boolean; reason?: string }) {
  need(a, "sales.refund");
  return db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`SELECT "id" FROM "Sale" WHERE "id" = ${saleId} AND "shopId" = ${shopId} FOR UPDATE`);
    if (!locked.length) throw new DomainError("not_found", 404);
    const sale = await tx.sale.findUniqueOrThrow({ where: { id: saleId }, include: { items: { include: { batches: { include: { batch: { select: { receivedAt: true } } } } } } } });
    const byId = new Map(sale.items.map((i) => [i.id, i]));
    let refundTotal = 0n, cogsReturned = 0n;
    const rows: { saleItemId: string; qty: number; refund: bigint }[] = [];

    for (const r of input.items) {
      const it = byId.get(r.saleItemId);
      if (!it) throw new DomainError("not_found", 404);
      if (r.qty > it.qty - it.qtyReturned) throw new DomainError("return_too_many", 409);
      // Пропорциональная сумма с учётом скидки; на последней единице — остаток, чтобы сумма возвратов равнялась lineTotal.
      const alreadyRefunded = (await tx.returnItem.aggregate({ where: { saleItemId: it.id }, _sum: { refund: true } }))._sum.refund ?? 0n;
      const refund = r.qty === it.qty - it.qtyReturned ? it.lineTotal - alreadyRefunded : (it.lineTotal * BigInt(r.qty)) / BigInt(it.qty);
      rows.push({ saleItemId: it.id, qty: r.qty, refund });
      refundTotal += refund;

      if (input.restock) {
        // Возвращаем в партии, из которых списывали, начиная с последних; учитываем, что часть уже могла быть возвращена.
        const alreadyQty = (await tx.returnItem.aggregate({ where: { saleItemId: it.id, ret: { restock: true } }, _sum: { qty: true } }))._sum.qty ?? 0; // только прошлые возвраты на склад
        const ordered = [...it.batches].sort((x, y) => +x.batch.receivedAt - +y.batch.receivedAt || x.batchId.localeCompare(y.batchId)); // порядок списания FIFO
        // сколько единиц каждой партии ещё не возвращено, считая что ранее возвращали с конца
        let skip = alreadyQty;
        const avail = [...ordered].reverse().map((b) => { const used = Math.min(skip, b.qty); skip -= used; return { ...b, free: b.qty - used }; });
        let left = r.qty;
        for (const b of avail) {
          if (!left) break;
          const put = Math.min(left, b.free);
          if (put <= 0) continue;
          await tx.stockBatch.update({ where: { id: b.batchId }, data: { qtyRemaining: { increment: put } } });
          await tx.stockMovement.create({ data: { shopId, variantId: it.variantId, type: "RETURN", qtyDelta: put, unitCost: b.unitCost, refType: "Sale", refId: sale.id, reason: input.reason, userId: a.userId } });
          cogsReturned += BigInt(put) * b.unitCost; left -= put;
        }
        if (left) throw new DomainError("return_too_many", 409);
        await tx.productVariant.update({ where: { id: it.variantId }, data: { quantity: { increment: r.qty } } });
      }
      await tx.saleItem.update({ where: { id: it.id }, data: { qtyReturned: { increment: r.qty } } });
    }

    const ret = await tx.saleReturn.create({ data: { shopId, saleId, userId: a.userId, reason: input.reason, refundTotal, cogsReturned, restock: input.restock } });
    await tx.returnItem.createMany({ data: rows.map((x) => ({ returnId: ret.id, saleItemId: x.saleItemId, qty: x.qty, refund: x.refund })) });

    const fresh = await tx.saleItem.findMany({ where: { saleId }, select: { qty: true, qtyReturned: true } });
    const all = fresh.every((i) => i.qtyReturned === i.qty);
    await tx.sale.update({ where: { id: saleId }, data: { status: all ? "RETURNED" : "PARTIALLY_RETURNED" } });
    await audit(tx, a, shopId, "sale.refund", "Sale", saleId, { refund: Number(refundTotal), restock: input.restock });
    return { refundTotal: Number(refundTotal) };
  });
}
