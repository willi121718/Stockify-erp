import type { Response } from "express";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { AuthError } from "../auth/policy.js";
import {
  type Auth,
  identityOf,
  masterError,
  masterRouter,
  scopedId,
} from "../master/policy.js";
import {
  actionVersion,
  documentList,
  type DocumentKind,
} from "./document-policy.js";
import {
  completeDocument,
  documentWrite,
  saveAdjustment,
  saveTransfer,
} from "./document-posting.js";

const location = {
  select: { id: true, code: true, name: true, isActive: true },
} as const;
const actor = { select: { id: true, name: true } } as const;
const product = {
  select: { id: true, sku: true, name: true, isActive: true, unit: location },
} as const;
const summary = {
  id: true,
  status: true,
  version: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  postedAt: true,
  cancelledAt: true,
  creator: actor,
  poster: actor,
  canceller: actor,
} as const;
const adjustment = {
  ...summary,
  reason: true,
  operationType: true,
  warehouse: location,
} as const;
const transfer = {
  ...summary,
  sourceWarehouse: location,
  destinationWarehouse: location,
} as const;
const byProduct = { orderBy: { productId: "asc" } } as const;

async function readDocument(
  tx: Prisma.TransactionClient,
  kind: DocumentKind,
  where: { id: string; organizationId: number },
) {
  if (kind === "adjustments") {
    const doc = await tx.stockAdjustment.findUnique({
      where,
      select: {
        ...adjustment,
        items: {
          ...byProduct,
          select: {
            product,
            countedQuantity: true,
            expectedQuantity: true,
            expectedSequence: true,
          },
        },
      },
    });
    if (doc) {
      return {
        ...doc,
        items: doc.items.map((row) => ({
          ...row,
          countedQuantity: row.countedQuantity.toFixed(3),
          expectedQuantity: row.expectedQuantity.toFixed(3),
        })),
      };
    }
  } else {
    const doc = await tx.stockTransfer.findUnique({
      where,
      select: {
        ...transfer,
        items: { ...byProduct, select: { product, quantity: true } },
      },
    });
    if (doc)
      return {
        ...doc,
        operationType: "STOCK_TRANSFER" as const,
        items: doc.items.map((row) => ({
          ...row,
          quantity: row.quantity.toFixed(3),
        })),
      };
  }
  throw new AuthError(404, "Dokumen stok tidak ditemukan.");
}

export function inventoryDocuments(
  database: PrismaClient,
  auth: Auth,
  origin: string,
  kind: DocumentKind,
) {
  const router = masterRouter("inventoryDocuments", auth, origin);

  router.get("/", async (request, response) => {
    const options = documentList(request.query, kind);
    const organizationId = identityOf(response).organizationId;
    const page = {
      skip: options.skip,
      take: options.pageSize,
      orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
    };
    const query = options.search
      ? { contains: options.search, mode: "insensitive" as const }
      : undefined;
    const id =
      request.query.search &&
      typeof request.query.search === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        request.query.search.trim(),
      )
        ? request.query.search.trim()
        : undefined;
    const warehouseSearch = [{ code: query }, { name: query }];
    const general = { organizationId, status: options.status };
    const result = await database.$transaction(
      async (tx) => {
        if (kind === "adjustments") {
          const where = {
            ...general,
            operationType: options.operationType,
            warehouseId: options.warehouseId,
            OR: query
              ? [
                  { reason: query },
                  { notes: query },
                  { warehouse: { OR: warehouseSearch } },
                  ...(id ? [{ id }] : []),
                ]
              : undefined,
          };
          const items = await tx.stockAdjustment.findMany({
            where,
            ...page,
            select: adjustment,
          });
          return { items, total: await tx.stockAdjustment.count({ where }) };
        }
        const where = {
          ...general,
          AND: [
            ...(options.warehouseId
              ? [
                  {
                    OR: [
                      { sourceWarehouseId: options.warehouseId },
                      { destinationWarehouseId: options.warehouseId },
                    ],
                  },
                ]
              : []),
            ...(query
              ? [
                  {
                    OR: [
                      { notes: query },
                      { sourceWarehouse: { OR: warehouseSearch } },
                      { destinationWarehouse: { OR: warehouseSearch } },
                      ...(id ? [{ id }] : []),
                    ],
                  },
                ]
              : []),
          ],
        };
        const items = await tx.stockTransfer.findMany({
          where,
          ...page,
          select: transfer,
        });
        return {
          items: items.map((doc) => ({
            ...doc,
            operationType: "STOCK_TRANSFER" as const,
          })),
          total: await tx.stockTransfer.count({ where }),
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
    const where = scopedId(
      identityOf(response).organizationId,
      request.params.id,
    );
    const item = await database.$transaction(
      (tx) => readDocument(tx, kind, where),
      { isolationLevel: "RepeatableRead" },
    );
    response.json({ item });
  });

  const save = kind === "adjustments" ? saveAdjustment : saveTransfer;
  async function write(response: Response, body: unknown, id?: string) {
    const identity = identityOf(response);
    const organizationId = identity.organizationId;
    try {
      const item = await documentWrite(database, organizationId, async (tx) => {
        const documentId = await save(tx, identity, body, id);
        return readDocument(tx, kind, { organizationId, id: documentId });
      });
      response.status(id ? 200 : 201).json({ item });
    } catch (error) {
      throw masterError(error);
    }
  }

  router.post("/", (request, response) => write(response, request.body));
  router.patch("/:id", (request, response) =>
    write(
      response,
      request.body,
      scopedId(identityOf(response).organizationId, request.params.id).id,
    ),
  );
  for (const action of ["post", "cancel"] as const) {
    router.post("/:id/" + action, async (request, response) => {
      const identity = identityOf(response);
      const where = scopedId(identity.organizationId, request.params.id);
      const version = actionVersion(request.body);
      const item = await documentWrite(
        database,
        identity.organizationId,
        async (tx) => {
          await completeDocument(
            tx,
            kind,
            where,
            identity.user.id,
            action,
            version,
          );
          return readDocument(tx, kind, where);
        },
      );
      response.json({ item });
    });
  }
  return router;
}
