import { setTimeout as pause } from "node:timers/promises";
import { tryCatalogStockLock } from "../../db/catalog-stock-lock.js";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import { AuthError } from "../auth/policy.js";
import type { Identity } from "../auth/service.js";
import {
  adjustmentDraft,
  checkDraft,
  checkSnapshot,
  transferDraft,
  type DocumentKind,
} from "./document-policy.js";
import { postInventory } from "./posting.js";

type Tx = Prisma.TransactionClient;
type Scope = { id: string; organizationId: number };
const zero = new Prisma.Decimal(0);

export function documentWrite<T>(
  database: PrismaClient,
  organizationId: number,
  work: (tx: Tx) => Promise<T>,
) {
  return database.$transaction(
    async (tx) => {
      const deadline = performance.now() + 8_000;
      while (!(await tryCatalogStockLock(tx, organizationId))) {
        if (performance.now() >= deadline) {
          throw new AuthError(
            409,
            "Operasi stok lain sedang diproses. Coba lagi.",
          );
        }
        await pause(100);
      }
      return work(tx);
    },
    { isolationLevel: "ReadCommitted", timeout: 30_000 },
  );
}

async function activeReferences(
  tx: Tx,
  organizationId: number,
  warehouses: string[],
  products: string[],
) {
  const productCount = await tx.product.count({
    where: { organizationId, id: { in: products }, isActive: true },
  });
  const warehouseCount = await tx.warehouse.count({
    where: { organizationId, id: { in: warehouses }, isActive: true },
  });
  if (
    productCount !== products.length ||
    warehouseCount !== warehouses.length
  ) {
    throw new AuthError(
      409,
      "Pilih gudang dan produk aktif dari organisasi ini.",
    );
  }
}

async function snapshots(
  tx: Tx,
  organizationId: number,
  warehouseId: string,
  products: string[],
) {
  const rows = await tx.inventoryBalance.findMany({
    where: { organizationId, warehouseId, productId: { in: products } },
    select: { productId: true, quantityOnHand: true, postingSequence: true },
  });
  return new Map(rows.map((row) => [row.productId, row]));
}

function notFound(): never {
  throw new AuthError(404, "Dokumen stok tidak ditemukan.");
}

export async function saveAdjustment(
  tx: Tx,
  identity: Identity,
  body: unknown,
  id?: string,
) {
  const organizationId = identity.organizationId;
  const where = id ? { id, organizationId } : undefined;
  const existing = where && (await tx.stockAdjustment.findUnique({ where }));
  if (where && !existing) notFound();
  const { warehouseId, reason, notes, operationType, version, items } =
    adjustmentDraft(body, existing?.operationType);
  if (existing) checkDraft(existing.status, existing.version, version);
  const products = items.map((row) => row.productId);
  await activeReferences(tx, organizationId, [warehouseId], products);
  if (operationType === "STOCK_ADJUSTMENT") {
    const current = await snapshots(tx, organizationId, warehouseId, products);
    for (const line of items) {
      const stock = current.get(line.productId);
      checkSnapshot(
        line.expectedQuantity,
        line.expectedSequence,
        stock?.quantityOnHand ?? zero,
        stock?.postingSequence ?? 0,
      );
    }
  }

  const values = { warehouseId, reason, notes };
  const header = where
    ? await tx.stockAdjustment.update({
        where,
        data: { ...values, version: { increment: 1 } },
        select: { id: true },
      })
    : await tx.stockAdjustment.create({
        data: {
          ...values,
          organizationId,
          operationType,
          createdBy: identity.user.id,
        },
        select: { id: true },
      });
  if (where)
    await tx.stockAdjustmentItem.deleteMany({
      where: { organizationId, adjustmentId: header.id },
    });
  await tx.stockAdjustmentItem.createMany({
    data: items.map((line) => ({
      ...line,
      organizationId,
      adjustmentId: header.id,
    })),
  });
  return header.id;
}

export async function saveTransfer(
  tx: Tx,
  identity: Identity,
  body: unknown,
  id?: string,
) {
  const organizationId = identity.organizationId;
  const where = id ? { id, organizationId } : undefined;
  const existing = where && (await tx.stockTransfer.findUnique({ where }));
  if (where && !existing) notFound();
  const { sourceWarehouseId, destinationWarehouseId, notes, version, items } =
    transferDraft(body, !!where);
  if (existing) checkDraft(existing.status, existing.version, version);
  await activeReferences(
    tx,
    organizationId,
    [sourceWarehouseId, destinationWarehouseId],
    items.map((row) => row.productId),
  );

  const values = { sourceWarehouseId, destinationWarehouseId, notes };
  const header = where
    ? await tx.stockTransfer.update({
        where,
        data: { ...values, version: { increment: 1 } },
        select: { id: true },
      })
    : await tx.stockTransfer.create({
        data: { ...values, organizationId, createdBy: identity.user.id },
        select: { id: true },
      });
  if (where)
    await tx.stockTransferItem.deleteMany({
      where: { organizationId, transferId: header.id },
    });
  await tx.stockTransferItem.createMany({
    data: items.map((line) => ({
      ...line,
      organizationId,
      transferId: header.id,
    })),
  });
  return header.id;
}

async function postLine(
  tx: Tx,
  where: Scope,
  actor: string,
  warehouseId: string,
  productId: string,
  type: "OPENING_STOCK" | "STOCK_ADJUSTMENT" | "STOCK_TRANSFER",
  delta: Prisma.Decimal,
) {
  const direction = delta.isNegative() ? "OUT" : "IN";
  await postInventory(tx, {
    organizationId: where.organizationId,
    warehouseId,
    productId,
    performedBy: actor,
    quantityDelta: delta.toFixed(3),
    movementType: direction === "OUT" ? "DECREASE" : "INCREASE",
    operationId: [type, where.id, productId, direction].join(":"),
    reference: { type, id: where.id, line: productId },
  });
}

export async function completeDocument(
  tx: Tx,
  kind: DocumentKind,
  where: Scope,
  actor: string,
  action: "post" | "cancel",
  version: number,
) {
  const timestamp = new Date();
  const data =
    action === "post"
      ? {
          status: "POSTED" as const,
          postedAt: timestamp,
          postedBy: actor,
          version: { increment: 1 },
        }
      : {
          status: "CANCELLED" as const,
          cancelledAt: timestamp,
          cancelledBy: actor,
          version: { increment: 1 },
        };
  const items = { orderBy: { productId: "asc" as const } };
  if (kind === "adjustments") {
    const doc = await tx.stockAdjustment.findUnique({
      where,
      include: { items },
    });
    if (!doc) notFound();
    if (action === "post" && doc.status === "POSTED") return;
    checkDraft(doc.status, doc.version, version);
    if (action === "post") {
      const productIds = doc.items.map((row) => row.productId);
      await activeReferences(
        tx,
        where.organizationId,
        [doc.warehouseId],
        productIds,
      );
      const stock = await snapshots(
        tx,
        where.organizationId,
        doc.warehouseId,
        productIds,
      );
      const opening = doc.operationType === "OPENING_STOCK";
      const moved = new Set(
        opening
          ? (
              await tx.stockMovement.findMany({
                where: {
                  organizationId: where.organizationId,
                  warehouseId: doc.warehouseId,
                  productId: { in: productIds },
                },
                distinct: ["productId"],
                select: { productId: true },
              })
            ).map((row) => row.productId)
          : [],
      );
      let changed = false;
      for (const row of doc.items) {
        const current = stock.get(row.productId);
        const quantity = current?.quantityOnHand ?? zero;
        const sequence = current?.postingSequence ?? 0;
        if (
          opening &&
          (sequence !== 0 || !quantity.isZero() || moved.has(row.productId))
        ) {
          throw new AuthError(
            409,
            "Stok awal hanya dapat diposting pada produk dan gudang tanpa riwayat.",
          );
        }
        checkSnapshot(
          row.expectedQuantity,
          row.expectedSequence,
          quantity,
          sequence,
        );
        const delta = row.countedQuantity.minus(quantity);
        if (!delta.isZero()) {
          await postLine(
            tx,
            where,
            actor,
            doc.warehouseId,
            row.productId,
            doc.operationType,
            delta,
          );
          changed = true;
        }
      }
      if (!changed)
        throw new AuthError(
          409,
          "Tidak ada selisih kuantitas untuk diposting.",
        );
    }
    await tx.stockAdjustment.update({ where, data, select: { id: true } });
    return;
  }

  const doc = await tx.stockTransfer.findUnique({ where, include: { items } });
  if (!doc) notFound();
  if (action === "post" && doc.status === "POSTED") return;
  checkDraft(doc.status, doc.version, version);
  if (action === "post") {
    if (doc.items.length === 0)
      throw new AuthError(409, "Transfer harus memiliki baris produk.");
    for (const row of doc.items) {
      await postLine(
        tx,
        where,
        actor,
        doc.sourceWarehouseId,
        row.productId,
        "STOCK_TRANSFER",
        row.quantity.negated(),
      );
      await postLine(
        tx,
        where,
        actor,
        doc.destinationWarehouseId,
        row.productId,
        "STOCK_TRANSFER",
        row.quantity,
      );
    }
  }
  await tx.stockTransfer.update({ where, data, select: { id: true } });
}
