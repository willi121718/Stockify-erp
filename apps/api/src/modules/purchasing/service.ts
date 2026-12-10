import { Prisma } from "../../generated/prisma/client.js";
import { AuthError } from "../auth/policy.js";
import type { Identity } from "../auth/service.js";
import { postInventory } from "../inventory/posting.js";
import { checkVersion, orderDraft, receiptDraft } from "./policy.js";

export type Tx = Prisma.TransactionClient;
export type Scope = { organizationId: number; id: string };
const zero = new Prisma.Decimal(0);

function missing(): never {
  throw new AuthError(404, "Dokumen pembelian tidak ditemukan.");
}

function conflict(message: string): never {
  throw new AuthError(409, message);
}

function draft(status: string) {
  if (status !== "DRAFT")
    conflict("Dokumen hanya dapat diubah dalam status draf.");
}

function receivable(status: string) {
  if (status !== "CONFIRMED" && status !== "PARTIALLY_RECEIVED") {
    conflict(
      "PO harus terkonfirmasi dan masih memiliki kuantitas yang belum diterima.",
    );
  }
}

async function activeOrderReferences(
  tx: Tx,
  organizationId: number,
  supplierId: string,
  warehouseId: string,
) {
  const supplier = await tx.supplier.findFirst({
    where: { organizationId, id: supplierId, isActive: true },
    select: { id: true },
  });
  if (!supplier) conflict("Pilih pemasok aktif.");
  const warehouse = await tx.warehouse.findFirst({
    where: { organizationId, id: warehouseId, isActive: true },
    select: { id: true },
  });
  if (!warehouse) conflict("Pilih gudang tujuan aktif.");
}

async function productUnits(
  tx: Tx,
  organizationId: number,
  productIds: string[],
) {
  const products = await tx.product.findMany({
    where: { organizationId, id: { in: productIds }, isActive: true },
    select: {
      id: true,
      unit: { select: { id: true, code: true, name: true } },
    },
  });
  if (products.length !== productIds.length)
    conflict("Semua produk pada dokumen harus aktif.");
  return new Map(products.map((product) => [product.id, product.unit]));
}

export async function receivedQuantities(
  tx: Tx,
  organizationId: number,
  purchaseOrderId: string,
) {
  const rows = await tx.goodsReceiptItem.groupBy({
    by: ["productId"],
    where: { organizationId, purchaseOrderId, receipt: { status: "POSTED" } },
    _sum: { receivedQuantity: true },
  });
  return new Map(
    rows.map((row) => [row.productId, row._sum.receivedQuantity ?? zero]),
  );
}

export function receivedFor(
  received: Map<string, Prisma.Decimal>,
  productId: string,
) {
  return received.get(productId) ?? zero;
}

export async function saveOrder(
  tx: Tx,
  actor: Identity,
  request: unknown,
  orderId?: string,
) {
  const organizationId = actor.organizationId;
  const parsed = orderDraft(request, !!orderId);
  const where = orderId ? { organizationId, id: orderId } : undefined;
  if (where) {
    const existing = await tx.purchaseOrder.findUnique({
      where,
      select: { status: true, version: true },
    });
    if (!existing) missing();
    draft(existing.status);
    checkVersion(existing.version, parsed.version!);
  }
  const {
    supplierId,
    warehouseId,
    orderDate,
    expectedDeliveryDate,
    notes,
    totalAmount,
    items,
  } = parsed;
  const values = {
    supplierId,
    warehouseId,
    orderDate,
    expectedDeliveryDate,
    notes,
    totalAmount,
  };
  await activeOrderReferences(
    tx,
    organizationId,
    values.supplierId,
    values.warehouseId,
  );
  const units = await productUnits(
    tx,
    organizationId,
    items.map((line) => line.productId),
  );
  const header = where
    ? await tx.purchaseOrder.update({
        where,
        data: { ...values, version: { increment: 1 } },
        select: { id: true },
      })
    : await tx.purchaseOrder.create({
        data: { ...values, organizationId, createdBy: actor.user.id },
        select: { id: true },
      });
  if (where)
    await tx.purchaseOrderItem.deleteMany({
      where: { organizationId, purchaseOrderId: header.id },
    });
  await tx.purchaseOrderItem.createMany({
    data: items.map((line) => {
      const unit = units.get(line.productId)!;
      return {
        ...line,
        organizationId,
        purchaseOrderId: header.id,
        unitId: unit.id,
        unitCode: unit.code,
        unitName: unit.name,
      };
    }),
  });
  return header.id;
}

export async function closeOrder(
  tx: Tx,
  where: Scope,
  actor: string,
  version: number,
  action: "confirm" | "cancel",
) {
  const order = await tx.purchaseOrder.findUnique({
    where,
    select: {
      status: true,
      version: true,
      supplierId: true,
      warehouseId: true,
      items: { select: { productId: true, unitId: true } },
    },
  });
  if (!order) missing();
  checkVersion(order.version, version);
  if (action === "cancel") {
    if (order.status !== "DRAFT" && order.status !== "CONFIRMED")
      conflict(
        "PO yang sudah memiliki penerimaan atau ditutup tidak dapat dibatalkan.",
      );
    await tx.purchaseOrder.update({
      where,
      data: {
        status: "CANCELLED",
        cancelledBy: actor,
        cancelledAt: new Date(),
        version: { increment: 1 },
      },
      select: { id: true },
    });
    return;
  }

  draft(order.status);
  await activeOrderReferences(
    tx,
    where.organizationId,
    order.supplierId,
    order.warehouseId,
  );
  const units = await productUnits(
    tx,
    where.organizationId,
    order.items.map((line) => line.productId),
  );
  if (
    !order.items.length ||
    order.items.some((line) => units.get(line.productId)?.id !== line.unitId)
  ) {
    conflict("Tinjau kembali baris PO dan satuan produk sebelum konfirmasi.");
  }
  await tx.purchaseOrder.update({
    where,
    data: {
      status: "CONFIRMED",
      confirmedBy: actor,
      confirmedAt: new Date(),
      version: { increment: 1 },
    },
    select: { id: true },
  });
}

type ReceiptLine = {
  productId: string;
  receivedQuantity: string | Prisma.Decimal;
};

function validateReceiptQuantities(
  items: ReceiptLine[],
  ordered: Map<string, Prisma.Decimal>,
  received: Map<string, Prisma.Decimal>,
) {
  for (const line of items) {
    const limit = ordered.get(line.productId);
    if (!limit)
      conflict("Produk penerimaan harus berasal dari baris PO yang sama.");
    if (
      receivedFor(received, line.productId)
        .plus(line.receivedQuantity)
        .gt(limit)
    ) {
      conflict(
        "Kuantitas penerimaan melebihi sisa PO. Muat ulang pemenuhan dan tinjau draf.",
      );
    }
  }
}

export async function saveReceipt(
  tx: Tx,
  actor: Identity,
  request: unknown,
  receiptId?: string,
) {
  const organizationId = actor.organizationId;
  const parsed = receiptDraft(request, !!receiptId);
  const where = receiptId ? { id: receiptId, organizationId } : undefined;
  const existing = where
    ? await tx.goodsReceipt.findUnique({
        where,
        select: { purchaseOrderId: true, status: true, version: true },
      })
    : null;
  if (where && !existing) missing();
  if (existing) {
    draft(existing.status);
    checkVersion(existing.version, parsed.version!);
  }
  const purchaseOrderId = existing?.purchaseOrderId ?? parsed.purchaseOrderId!;
  const order = await tx.purchaseOrder.findUnique({
    where: { organizationId, id: purchaseOrderId },
    select: {
      status: true,
      items: { select: { productId: true, orderedQuantity: true } },
    },
  });
  if (!order) missing();
  receivable(order.status);
  const received = await receivedQuantities(
    tx,
    organizationId,
    purchaseOrderId,
  );
  validateReceiptQuantities(
    parsed.items,
    new Map(order.items.map((line) => [line.productId, line.orderedQuantity])),
    received,
  );

  const values = { deliveryRef: parsed.deliveryRef, notes: parsed.notes };
  const header = where
    ? await tx.goodsReceipt.update({
        where,
        data: { ...values, version: { increment: 1 } },
        select: { id: true },
      })
    : await tx.goodsReceipt.create({
        data: {
          ...values,
          organizationId,
          purchaseOrderId,
          createdBy: actor.user.id,
        },
        select: { id: true },
      });
  if (where)
    await tx.goodsReceiptItem.deleteMany({
      where: { organizationId, receiptId: header.id },
    });
  await tx.goodsReceiptItem.createMany({
    data: parsed.items.map((line) => ({
      ...line,
      organizationId,
      purchaseOrderId,
      receiptId: header.id,
    })),
  });
  return header.id;
}

export async function closeReceipt(
  tx: Tx,
  where: Scope,
  actor: string,
  version: number,
  action: "post" | "cancel",
) {
  const receipt = await tx.goodsReceipt.findUnique({
    where,
    select: {
      status: true,
      version: true,
      purchaseOrderId: true,
      items: {
        orderBy: { productId: "asc" },
        select: { productId: true, receivedQuantity: true },
      },
    },
  });
  if (!receipt) missing();
  if (action === "post" && receipt.status === "POSTED") return;
  draft(receipt.status);
  checkVersion(receipt.version, version);
  if (action === "cancel") {
    await tx.goodsReceipt.update({
      where,
      data: {
        status: "CANCELLED",
        cancelledBy: actor,
        cancelledAt: new Date(),
        version: { increment: 1 },
      },
      select: { id: true },
    });
    return;
  }

  const orderWhere = {
    organizationId: where.organizationId,
    id: receipt.purchaseOrderId,
  };
  const order = await tx.purchaseOrder.findUnique({
    where: orderWhere,
    select: {
      status: true,
      warehouseId: true,
      items: {
        select: { productId: true, unitId: true, orderedQuantity: true },
      },
    },
  });
  if (!order) missing();
  receivable(order.status);
  if (!receipt.items.length)
    conflict("Penerimaan harus memiliki baris produk.");
  const received = await receivedQuantities(
    tx,
    where.organizationId,
    receipt.purchaseOrderId,
  );
  const ordered = new Map(order.items.map((line) => [line.productId, line]));
  validateReceiptQuantities(
    receipt.items,
    new Map(order.items.map((line) => [line.productId, line.orderedQuantity])),
    received,
  );
  const units = await productUnits(
    tx,
    where.organizationId,
    receipt.items.map((line) => line.productId),
  );

  for (const line of receipt.items) {
    if (ordered.get(line.productId)?.unitId !== units.get(line.productId)?.id) {
      conflict("Satuan dasar produk telah berubah sejak PO dikonfirmasi.");
    }
    await postInventory(tx, {
      organizationId: where.organizationId,
      performedBy: actor,
      warehouseId: order.warehouseId,
      productId: line.productId,
      movementType: "INCREASE",
      quantityDelta: line.receivedQuantity.toFixed(3),
      operationId:
        "PURCHASE_RECEIPT:" + where.id + ":" + line.productId + ":IN",
      reference: {
        type: "PURCHASE_RECEIPT",
        id: where.id,
        line: line.productId,
      },
    });
    received.set(
      line.productId,
      receivedFor(received, line.productId).plus(line.receivedQuantity),
    );
  }

  await tx.goodsReceipt.update({
    where,
    data: {
      status: "POSTED",
      postedBy: actor,
      postedAt: new Date(),
      version: { increment: 1 },
    },
    select: { id: true },
  });
  const complete = order.items.every((line) =>
    receivedFor(received, line.productId).equals(line.orderedQuantity),
  );
  await tx.purchaseOrder.update({
    where: orderWhere,
    data: {
      status: complete ? "RECEIVED" : "PARTIALLY_RECEIVED",
      version: { increment: 1 },
    },
    select: { id: true },
  });
}
