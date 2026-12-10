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
import { documentNumber, id, salesList, type SalesKind } from "./policy.js";
import {
  closeOrder,
  closeIssue,
  issuedFor,
  issuedQuantities,
  saveOrder,
  saveIssue,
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
const orderLocation = { warehouse: party, customer: party } as const;
const orderSummary = {
  ...common,
  ...orderLocation,
  orderDate: true,
  expectedDeliveryDate: true,
  confirmedAt: true,
} as const;
const issueSummary = {
  ...common,
  deliveryRef: true,
  postedAt: true,
  order: { select: { id: true, ...orderLocation } },
} as const;

function named<T extends { id: string }>(kind: SalesKind, row: T) {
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

function issueView<T extends { id: string; order: { id: string } }>(row: T) {
  return named("issues", { ...row, order: named("orders", row.order) });
}

async function readOrder(tx: Tx, where: Scope, financial: boolean) {
  const record = await tx.salesOrder.findUnique({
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
      issues: {
        where: { status: "POSTED" },
        orderBy: [{ postedAt: "desc" }, { id: "desc" }],
        select: { id: true, postedAt: true, status: true, deliveryRef: true },
      },
    },
  });
  if (!record) throw new AuthError(404, "SO tidak ditemukan.");
  const issued = await issuedQuantities(tx, where.organizationId, record.id);
  const { items, issues, ...header } = record;
  const balances = await tx.inventoryBalance.findMany({
    where: {
      organizationId: where.organizationId,
      warehouseId: record.warehouse.id,
      productId: { in: items.map((line) => line.product.id) },
    },
    select: { productId: true, quantityOnHand: true },
  });
  const available = new Map(
    balances.map((row) => [row.productId, row.quantityOnHand.toFixed(3)]),
  );
  return {
    ...orderView(header),
    items: items.map(({ orderedQuantity, unitPrice, subtotal, ...row }) => {
      const fulfilled = issuedFor(issued, row.product.id);
      return {
        ...row,
        orderedQuantity: orderedQuantity.toFixed(3),
        issuedQuantity: fulfilled.toFixed(3),
        remainingQuantity: orderedQuantity.minus(fulfilled).toFixed(3),
        availableQuantity: available.get(row.product.id) ?? "0.000",
        ...(financial
          ? { unitPrice: unitPrice.toFixed(2), subtotal: subtotal.toFixed(2) }
          : {}),
      };
    }),
    issues: issues.map((row) => named("issues", row)),
  };
}

async function readIssue(tx: Tx, where: Scope, financial: boolean) {
  const record = await tx.goodsIssue.findUnique({
    where,
    select: {
      ...issueSummary,
      creator: actor,
      poster: actor,
      canceller: actor,
      items: {
        orderBy: { productId: "asc" },
        select: {
          issuedQuantity: true,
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
  if (!record) throw new AuthError(404, "Pengeluaran tidak ditemukan.");
  const { items, ...header } = record;
  const movements =
    record.status === "POSTED"
      ? await tx.stockMovement.findMany({
          where: {
            organizationId: where.organizationId,
            referenceType: "SALES_ISSUE",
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
    ...issueView(header),
    items: items.map(
      ({ issuedQuantity, orderItem: { unitPrice, ...line } }) => ({
        ...line,
        issuedQuantity: issuedQuantity.toFixed(3),
        movement: movementsByProduct.get(line.product.id) ?? null,
        ...(financial ? { unitPrice: unitPrice.toFixed(2) } : {}),
      }),
    ),
  };
}

export function salesRoutes(
  database: PrismaClient,
  auth: Auth,
  origin: string,
  kind: SalesKind,
) {
  const orders = kind === "orders";
  const router = masterRouter(
    orders ? "salesOrders" : "goodsIssues",
    auth,
    origin,
  );
  const read = orders ? readOrder : readIssue;
  const save = orders ? saveOrder : saveIssue;

  router.get("/", async (request, response) => {
    const identity = identityOf(response);
    const organizationId = identity.organizationId;
    const financial = identity.user.role !== "WAREHOUSE";
    const options = salesList(request.query, kind);
    const page = { skip: options.skip, take: options.pageSize };
    const search = options.search
      ? { contains: options.search, mode: "insensitive" as const }
      : undefined;
    const customerMatch = { OR: [{ code: search }, { name: search }] };
    const linked = {
      customerId: options.customerId,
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
                  { customer: customerMatch },
                  { notes: search },
                  ...(options.matchingId ? [{ id: options.matchingId }] : []),
                ]
              : undefined,
          };
          const rows = await tx.salesOrder.findMany({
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
            total: await tx.salesOrder.count({ where }),
          };
        }
        const where = {
          organizationId,
          salesOrderId: options.orderId,
          status: options.issueStatus,
          order: linked,
          createdAt: { gte: options.from, lt: options.to },
          OR: search
            ? [
                { order: { customer: customerMatch } },
                { deliveryRef: search },
                { notes: search },
                ...(options.matchingId ? [{ id: options.matchingId }] : []),
              ]
            : undefined,
        };
        const rows = await tx.goodsIssue.findMany({
          where,
          ...page,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: issueSummary,
        });
        return {
          items: rows.map(issueView),
          total: await tx.goodsIssue.count({ where }),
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
            await closeIssue(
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
