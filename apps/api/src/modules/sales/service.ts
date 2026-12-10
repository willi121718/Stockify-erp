import { Prisma } from "../../generated/prisma/client.js";
import { AuthError } from "../auth/policy.js";
import type { Identity } from "../auth/service.js";
import { postInventory } from "../inventory/posting.js";
import { checkVersion, orderDraft, issueDraft } from "./policy.js";

export type Tx = Prisma.TransactionClient;
export type Scope = { organizationId: number; id: string };
const zero = new Prisma.Decimal(0);

function missing(): never {
  throw new AuthError(404, "Dokumen penjualan tidak ditemukan.");
}

function conflict(message: string): never {
  throw new AuthError(409, message);
}

function draft(status: string) {
  if (status !== "DRAFT")
    conflict("Dokumen hanya dapat diubah dalam status draf.");
}

function fulfillable(status: string) {
  if (status !== "CONFIRMED" && status !== "PARTIALLY_FULFILLED") {
    conflict(
      "SO harus terkonfirmasi dan masih memiliki kuantitas yang belum dipenuhi.",
    );
  }
}

async function activeOrderReferences(
  tx: Tx,
  organizationId: number,
  customerId: string,
  warehouseId: string,
) {
  const customer = await tx.customer.findFirst({
    where: { organizationId, id: customerId, isActive: true },
    select: { id: true },
  });
  if (!customer) conflict("Pilih pelanggan aktif.");
  const warehouse = await tx.warehouse.findFirst({
    where: { organizationId, id: warehouseId, isActive: true },
    select: { id: true },
  });
  if (!warehouse) conflict("Pilih gudang asal aktif.");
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

export async function issuedQuantities(
  tx: Tx,
  organizationId: number,
  salesOrderId: string,
) {
  const rows = await tx.goodsIssueItem.groupBy({
    by: ["productId"],
    where: { organizationId, salesOrderId, issue: { status: "POSTED" } },
    _sum: { issuedQuantity: true },
  });
  return new Map(
    rows.map((row) => [row.productId, row._sum.issuedQuantity ?? zero]),
  );
}

export function issuedFor(
  issued: Map<string, Prisma.Decimal>,
  productId: string,
) {
  return issued.get(productId) ?? zero;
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
    const existing = await tx.salesOrder.findUnique({
      where,
      select: { status: true, version: true },
    });
    if (!existing) missing();
    draft(existing.status);
    checkVersion(existing.version, parsed.version!);
  }
  const {
    customerId,
    warehouseId,
    orderDate,
    expectedDeliveryDate,
    notes,
    totalAmount,
    items,
  } = parsed;
  const values = {
    customerId,
    warehouseId,
    orderDate,
    expectedDeliveryDate,
    notes,
    totalAmount,
  };
  await activeOrderReferences(
    tx,
    organizationId,
    values.customerId,
    values.warehouseId,
  );
  const units = await productUnits(
    tx,
    organizationId,
    items.map((line) => line.productId),
  );
  const header = where
    ? await tx.salesOrder.update({
        where,
        data: { ...values, version: { increment: 1 } },
        select: { id: true },
      })
    : await tx.salesOrder.create({
        data: { ...values, organizationId, createdBy: actor.user.id },
        select: { id: true },
      });
  if (where)
    await tx.salesOrderItem.deleteMany({
      where: { organizationId, salesOrderId: header.id },
    });
  await tx.salesOrderItem.createMany({
    data: items.map((line) => {
      const unit = units.get(line.productId)!;
      return {
        ...line,
        organizationId,
        salesOrderId: header.id,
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
  const order = await tx.salesOrder.findUnique({
    where,
    select: {
      status: true,
      version: true,
      customerId: true,
      warehouseId: true,
      items: { select: { productId: true, unitId: true } },
    },
  });
  if (!order) missing();
  checkVersion(order.version, version);
  if (action === "cancel") {
    if (order.status !== "DRAFT" && order.status !== "CONFIRMED")
      conflict(
        "SO yang sudah memiliki pengeluaran atau ditutup tidak dapat dibatalkan.",
      );
    await tx.salesOrder.update({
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
    order.customerId,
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
    conflict("Tinjau kembali baris SO dan satuan produk sebelum konfirmasi.");
  }
  await tx.salesOrder.update({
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

type IssueLine = {
  productId: string;
  issuedQuantity: string | Prisma.Decimal;
};

function validateIssueQuantities(
  items: IssueLine[],
  ordered: Map<string, Prisma.Decimal>,
  issued: Map<string, Prisma.Decimal>,
) {
  for (const line of items) {
    const limit = ordered.get(line.productId);
    if (!limit)
      conflict("Produk pengeluaran harus berasal dari baris SO yang sama.");
    if (issuedFor(issued, line.productId).plus(line.issuedQuantity).gt(limit)) {
      conflict(
        "Kuantitas pengeluaran melebihi sisa SO. Muat ulang pemenuhan dan tinjau draf.",
      );
    }
  }
}

export async function saveIssue(
  tx: Tx,
  actor: Identity,
  request: unknown,
  issueId?: string,
) {
  const organizationId = actor.organizationId;
  const parsed = issueDraft(request, !!issueId);
  const where = issueId ? { id: issueId, organizationId } : undefined;
  const existing = where
    ? await tx.goodsIssue.findUnique({
        where,
        select: { salesOrderId: true, status: true, version: true },
      })
    : null;
  if (where && !existing) missing();
  if (existing) {
    draft(existing.status);
    checkVersion(existing.version, parsed.version!);
  }
  const salesOrderId = existing?.salesOrderId ?? parsed.salesOrderId!;
  const order = await tx.salesOrder.findUnique({
    where: { organizationId, id: salesOrderId },
    select: {
      status: true,
      items: { select: { productId: true, orderedQuantity: true } },
    },
  });
  if (!order) missing();
  fulfillable(order.status);
  const issued = await issuedQuantities(tx, organizationId, salesOrderId);
  validateIssueQuantities(
    parsed.items,
    new Map(order.items.map((line) => [line.productId, line.orderedQuantity])),
    issued,
  );

  const values = { deliveryRef: parsed.deliveryRef, notes: parsed.notes };
  const header = where
    ? await tx.goodsIssue.update({
        where,
        data: { ...values, version: { increment: 1 } },
        select: { id: true },
      })
    : await tx.goodsIssue.create({
        data: {
          ...values,
          organizationId,
          salesOrderId,
          createdBy: actor.user.id,
        },
        select: { id: true },
      });
  if (where)
    await tx.goodsIssueItem.deleteMany({
      where: { organizationId, issueId: header.id },
    });
  await tx.goodsIssueItem.createMany({
    data: parsed.items.map((line) => ({
      ...line,
      organizationId,
      salesOrderId,
      issueId: header.id,
    })),
  });
  return header.id;
}

export async function closeIssue(
  tx: Tx,
  where: Scope,
  actor: string,
  version: number,
  action: "post" | "cancel",
) {
  const issue = await tx.goodsIssue.findUnique({
    where,
    select: {
      status: true,
      version: true,
      salesOrderId: true,
      items: {
        orderBy: { productId: "asc" },
        select: { productId: true, issuedQuantity: true },
      },
    },
  });
  if (!issue) missing();
  if (action === "post" && issue.status === "POSTED") return;
  draft(issue.status);
  checkVersion(issue.version, version);
  if (action === "cancel") {
    await tx.goodsIssue.update({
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
    id: issue.salesOrderId,
  };
  const order = await tx.salesOrder.findUnique({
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
  fulfillable(order.status);
  if (!issue.items.length) conflict("Pengeluaran harus memiliki baris produk.");
  const issued = await issuedQuantities(
    tx,
    where.organizationId,
    issue.salesOrderId,
  );
  const ordered = new Map(order.items.map((line) => [line.productId, line]));
  validateIssueQuantities(
    issue.items,
    new Map(order.items.map((line) => [line.productId, line.orderedQuantity])),
    issued,
  );
  const units = await productUnits(
    tx,
    where.organizationId,
    issue.items.map((line) => line.productId),
  );

  for (const line of issue.items) {
    if (ordered.get(line.productId)?.unitId !== units.get(line.productId)?.id) {
      conflict("Satuan dasar produk telah berubah sejak SO dikonfirmasi.");
    }
    await postInventory(tx, {
      organizationId: where.organizationId,
      performedBy: actor,
      warehouseId: order.warehouseId,
      productId: line.productId,
      movementType: "DECREASE",
      quantityDelta: line.issuedQuantity.negated().toFixed(3),
      operationId: "SALES_ISSUE:" + where.id + ":" + line.productId + ":OUT",
      reference: {
        type: "SALES_ISSUE",
        id: where.id,
        line: line.productId,
      },
    });
    issued.set(
      line.productId,
      issuedFor(issued, line.productId).plus(line.issuedQuantity),
    );
  }

  await tx.goodsIssue.update({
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
    issuedFor(issued, line.productId).equals(line.orderedQuantity),
  );
  await tx.salesOrder.update({
    where: orderWhere,
    data: {
      status: complete ? "FULFILLED" : "PARTIALLY_FULFILLED",
      version: { increment: 1 },
    },
    select: { id: true },
  });
}
