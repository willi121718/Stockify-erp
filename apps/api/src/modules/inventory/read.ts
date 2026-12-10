import type { PrismaClient } from "../../generated/prisma/client.js";
import type { MovementType } from "../../generated/prisma/enums.js";
import { AuthError, fields, userId } from "../auth/policy.js";
import {
  type Auth,
  identityOf,
  listOptions,
  masterRouter,
} from "../master/policy.js";

const balanceIdentity = {
  product: {
    select: {
      id: true,
      sku: true,
      name: true,
      unit: { select: { id: true, code: true, name: true } },
    },
  },
  warehouse: { select: { id: true, code: true, name: true } },
} as const;

function filters(
  query: Record<string, unknown>,
  movement: boolean,
): {
  list: ReturnType<typeof listOptions>;
  warehouseId: string | undefined;
  productId: string | undefined;
  movementType: MovementType | undefined;
  referenceType: string | undefined;
  referenceId: string | undefined;
} {
  const {
    warehouseId,
    productId,
    movementType,
    referenceType,
    referenceId,
    ...list
  } = fields(query, [
    "page",
    "pageSize",
    "search",
    "warehouseId",
    "productId",
    ...(movement ? ["movementType", "referenceType", "referenceId"] : []),
  ]);
  if (
    movementType !== undefined &&
    movementType !== "INCREASE" &&
    movementType !== "DECREASE"
  ) {
    throw new AuthError(400, "Filter tipe pergerakan tidak valid.");
  }
  if (
    referenceType !== undefined &&
    referenceType !== "OPENING_STOCK" &&
    referenceType !== "STOCK_ADJUSTMENT" &&
    referenceType !== "STOCK_TRANSFER" &&
    referenceType !== "PURCHASE_RECEIPT" &&
    referenceType !== "SALES_ISSUE"
  )
    throw new AuthError(400, "Tipe dokumen stok tidak valid.");
  return {
    list: listOptions(list),
    warehouseId: warehouseId === undefined ? undefined : userId(warehouseId),
    productId: productId === undefined ? undefined : userId(productId),
    movementType,
    referenceType,
    referenceId:
      referenceId === undefined ? undefined : userId(referenceId).toLowerCase(),
  };
}

function searchProduct(search: string) {
  const match = { contains: search, mode: "insensitive" as const };
  return search ? { OR: [{ sku: match }, { name: match }] } : undefined;
}

export function inventoryBalances(
  database: PrismaClient,
  auth: Auth,
  origin: string,
) {
  const router = masterRouter("inventoryBalances", auth, origin);
  router.get("/", async (request, response) => {
    const { list, warehouseId, productId } = filters(request.query, false);
    const where = {
      organizationId: identityOf(response).organizationId,
      warehouseId,
      productId,
      product: searchProduct(list.search),
    };
    const [balances, total] = await database.$transaction(
      [
        database.inventoryBalance.findMany({
          where,
          skip: list.skip,
          take: list.pageSize,
          orderBy: [
            { warehouse: { code: "asc" } },
            { product: { sku: "asc" } },
            { id: "asc" },
          ],
          select: {
            id: true,
            ...balanceIdentity,
            quantityOnHand: true,
            postingSequence: true,
            updatedAt: true,
          },
        }),
        database.inventoryBalance.count({ where }),
      ],
      { isolationLevel: "RepeatableRead" },
    );
    const items = balances.map((row) => ({
      ...row,
      quantityOnHand: row.quantityOnHand.toFixed(3),
    }));
    response.json({ items, total, page: list.page, pageSize: list.pageSize });
  });
  return router;
}

export function inventoryMovements(
  database: PrismaClient,
  auth: Auth,
  origin: string,
) {
  const router = masterRouter("inventoryMovements", auth, origin);
  router.get("/", async (request, response) => {
    const {
      list,
      warehouseId,
      productId,
      movementType,
      referenceType,
      referenceId,
    } = filters(request.query, true);
    const product = searchProduct(list.search);
    const where = {
      organizationId: identityOf(response).organizationId,
      warehouseId,
      productId,
      movementType,
      referenceType,
      referenceId,
      balance: product ? { product } : undefined,
    };
    const [movements, total] = await database.$transaction(
      [
        database.stockMovement.findMany({
          where,
          skip: list.skip,
          take: list.pageSize,
          orderBy: [
            { createdAt: "desc" },
            { postingSequence: "desc" },
            { id: "desc" },
          ],
          select: {
            id: true,
            movementType: true,
            quantityDelta: true,
            quantityBefore: true,
            quantityAfter: true,
            postingSequence: true,
            createdAt: true,
            operationId: true,
            referenceType: true,
            referenceId: true,
            referenceLine: true,
            actor: { select: { id: true, name: true } },
            balance: { select: balanceIdentity },
          },
        }),
        database.stockMovement.count({ where }),
      ],
      { isolationLevel: "RepeatableRead" },
    );
    const items = movements.map(({ balance, ...row }) => ({
      ...row,
      ...balance,
      quantityDelta: row.quantityDelta.toFixed(3),
      quantityBefore: row.quantityBefore.toFixed(3),
      quantityAfter: row.quantityAfter.toFixed(3),
    }));
    response.json({ items, total, page: list.page, pageSize: list.pageSize });
  });
  return router;
}
