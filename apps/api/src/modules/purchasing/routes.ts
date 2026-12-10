import type { Response } from "express";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { AuthError } from "../auth/policy.js";
import { actionVersion } from "../inventory/document-policy.js";
import { documentWrite } from "../inventory/document-posting.js";
import {
  type Auth,
  identityOf,
  masterError,
  masterRouter,
} from "../master/policy.js";
import {
  documentNumber,
  id,
  purchasingList,
  type PurchasingKind,
} from "./policy.js";
import {
  closeOrder,
  closeReceipt,
  receivedFor,
  receivedQuantities,
  saveOrder,
  saveReceipt,
  type Scope,
  type Tx,
} from "./service.js";

const party = {
  select: { id: true, code: true, name: true, isActive: true },
} as const;
const product = { select: { id: true, sku: true, name: true } } as const;
const actor = { select: { id: true, name: true } } as const;
const common = {
  id: true,
  status: true,
  version: true,
  notes: true,
  createdAt: true,
  cancelledAt: true,
} as const;
const orderLocation = { warehouse: party, supplier: party } as const;
const orderSummary = {
  ...common,
  ...orderLocation,
  orderDate: true,
  expectedDeliveryDate: true,
  confirmedAt: true,
} as const;
const receiptSummary = {
  ...common,
  deliveryRef: true,
  postedAt: true,
  order: { select: { id: true, ...orderLocation } },
} as const;

function named<T extends { id: string }>(kind: PurchasingKind, row: T) {
  return { ...row, number: documentNumber(kind, row.id) };
}

function orderView<
  T extends {
    id: string;
    orderDate: Date;
    expectedDeliveryDate: Date | null;
    totalAmount?: Prisma.Decimal;
  },
>(row: T) {
  const { totalAmount, ...details } = row;
  return named("orders", {
    ...details,
    orderDate: row.orderDate.toISOString().slice(0, 10),
    expectedDeliveryDate:
      row.expectedDeliveryDate?.toISOString().slice(0, 10) ?? null,
    ...(totalAmount ? { totalAmount: totalAmount.toFixed(2) } : {}),
  });
}

function receiptView<T extends { id: string; order: { id: string } }>(row: T) {
  return named("receipts", { ...row, order: named("orders", row.order) });
}

async function readOrder(tx: Tx, where: Scope, financial: boolean) {
  const record = await tx.purchaseOrder.findUnique({
    where,
    select: {
      ...orderSummary,
      totalAmount: financial,
      creator: actor,
      confirmer: actor,
      canceller: actor,
      items: {
        orderBy: { productId: "asc" },
        select: {
          product,
          unitCode: true,
          unitName: true,
          orderedQuantity: true,
          unitPrice: financial,
          subtotal: financial,
        },
      },
      receipts: {
        where: { status: "POSTED" },
        orderBy: [{ postedAt: "desc" }, { id: "desc" }],
        select: { id: true, postedAt: true, status: true, deliveryRef: true },
      },
    },
  });
  if (!record) throw new AuthError(404, "PO tidak ditemukan.");
  const received = await receivedQuantities(
    tx,
    where.organizationId,
    record.id,
  );
  const { items, receipts, ...header } = record;
  return {
    ...orderView(header),
    items: items.map(({ orderedQuantity, unitPrice, subtotal, ...row }) => {
      const fulfilled = receivedFor(received, row.product.id);
      return {
        ...row,
        orderedQuantity: orderedQuantity.toFixed(3),
        receivedQuantity: fulfilled.toFixed(3),
        remainingQuantity: orderedQuantity.minus(fulfilled).toFixed(3),
        ...(financial
          ? { unitPrice: unitPrice.toFixed(2), subtotal: subtotal.toFixed(2) }
          : {}),
      };
    }),
    receipts: receipts.map((row) => named("receipts", row)),
  };
}

async function readReceipt(tx: Tx, where: Scope, financial: boolean) {
  const record = await tx.goodsReceipt.findUnique({
    where,
    select: {
      ...receiptSummary,
      creator: actor,
      poster: actor,
      canceller: actor,
      items: {
        orderBy: { productId: "asc" },
        select: {
          receivedQuantity: true,
          orderItem: {
            select: {
              product,
              unitCode: true,
              unitName: true,
              unitPrice: financial,
            },
          },
        },
      },
    },
  });
  if (!record) throw new AuthError(404, "Penerimaan tidak ditemukan.");
  const { items, ...header } = record;
  const movements =
    record.status === "POSTED"
      ? await tx.stockMovement.findMany({
          where: {
            organizationId: where.organizationId,
            referenceType: "PURCHASE_RECEIPT",
            referenceId: record.id,
          },
          select: {
            id: true,
            referenceLine: true,
            operationId: true,
            postingSequence: true,
          },
        })
      : [];
  const movementsByProduct = new Map(
    movements.map(({ referenceLine, ...movement }) => [
      referenceLine,
      movement,
    ]),
  );
  return {
    ...receiptView(header),
    items: items.map(
      ({ receivedQuantity, orderItem: { unitPrice, ...line } }) => ({
        ...line,
        receivedQuantity: receivedQuantity.toFixed(3),
        movement: movementsByProduct.get(line.product.id) ?? null,
        ...(financial ? { unitPrice: unitPrice.toFixed(2) } : {}),
      }),
    ),
  };
}

export function purchasingRoutes(
  database: PrismaClient,
  auth: Auth,
  origin: string,
  kind: PurchasingKind,
) {
  const orders = kind === "orders";
  const router = masterRouter(
    orders ? "purchaseOrders" : "goodsReceipts",
    auth,
    origin,
  );
  const read = orders ? readOrder : readReceipt;
  const save = orders ? saveOrder : saveReceipt;

  router.get("/", async (request, response) => {
    const identity = identityOf(response);
    const organizationId = identity.organizationId;
    const financial = identity.user.role !== "WAREHOUSE";
    const options = purchasingList(request.query, kind);
    const page = { skip: options.skip, take: options.pageSize };
    const search = options.search
      ? { contains: options.search, mode: "insensitive" as const }
      : undefined;
    const supplierMatch = { OR: [{ code: search }, { name: search }] };
    const linked = {
      supplierId: options.supplierId,
      warehouseId: options.warehouseId,
    };
    const result = await database.$transaction(
      async (tx) => {
        if (orders) {
          const where = {
            organizationId,
            ...linked,
            status: options.orderStatus,
            orderDate: { gte: options.from, lte: options.to },
            OR: search
              ? [
                  { supplier: supplierMatch },
                  { notes: search },
                  ...(options.matchingId ? [{ id: options.matchingId }] : []),
                ]
              : undefined,
          };
          const rows = await tx.purchaseOrder.findMany({
            where,
            ...page,
            orderBy: [
              { orderDate: "desc" },
              { createdAt: "desc" },
              { id: "desc" },
            ],
            select: { ...orderSummary, totalAmount: financial },
          });
          return {
            items: rows.map(orderView),
            total: await tx.purchaseOrder.count({ where }),
          };
        }
        const where = {
          organizationId,
          purchaseOrderId: options.orderId,
          status: options.receiptStatus,
          order: linked,
          createdAt: { gte: options.from, lt: options.to },
          OR: search
            ? [
                { order: { supplier: supplierMatch } },
                { deliveryRef: search },
                { notes: search },
                ...(options.matchingId ? [{ id: options.matchingId }] : []),
              ]
            : undefined,
        };
        const rows = await tx.goodsReceipt.findMany({
          where,
          ...page,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: receiptSummary,
        });
        return {
          items: rows.map(receiptView),
          total: await tx.goodsReceipt.count({ where }),
        };
      },
      { isolationLevel: "RepeatableRead" },
    );
    response.json({
      ...result,
      page: options.page,
      pageSize: options.pageSize,
    });
  });

  router.get("/:id", async (request, response) => {
    const current = identityOf(response);
    const where = {
      id: id(request.params.id),
      organizationId: current.organizationId,
    };
    const item = await database.$transaction(
      async (tx) => read(tx, where, current.user.role !== "WAREHOUSE"),
      { isolationLevel: "RepeatableRead" },
    );
    response.json({ item });
  });

  async function write(
    response: Response,
    value: unknown,
    documentId?: string,
  ) {
    const current = identityOf(response);
    const organizationId = current.organizationId;
    try {
      const item = await documentWrite(database, organizationId, async (tx) => {
        const saved = await save(tx, current, value, documentId);
        return read(
          tx,
          { id: saved, organizationId },
          current.user.role !== "WAREHOUSE",
        );
      });
      response.status(documentId ? 200 : 201).json({ item });
    } catch (error) {
      throw masterError(error);
    }
  }

  router.post("/", (request, response) => write(response, request.body));
  router.patch("/:id", (request, response) =>
    write(response, request.body, id(request.params.id)),
  );
  const positive = orders ? "confirm" : "post";
  for (const action of [positive, "cancel"] as const) {
    router.post("/:id/" + action, async (request, response) => {
      const current = identityOf(response);
      const version = actionVersion(request.body);
      const where = {
        id: id(request.params.id),
        organizationId: current.organizationId,
      };
      const item = await documentWrite(
        database,
        where.organizationId,
        async (tx) => {
          if (orders)
            await closeOrder(
              tx,
              where,
              current.user.id,
              version,
              action === "cancel" ? "cancel" : "confirm",
            );
          else
            await closeReceipt(
              tx,
              where,
              current.user.id,
              version,
              action === "cancel" ? "cancel" : "post",
            );
          return read(tx, where, current.user.role !== "WAREHOUSE");
        },
      );
      response.json({ item });
    });
  }
  return router;
}
