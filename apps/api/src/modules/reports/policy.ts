import { Prisma } from "../../generated/prisma/client.js";
import type { Role } from "../../generated/prisma/enums.js";
import { AuthError, fields, userId } from "../auth/policy.js";
import { calendarDate } from "../finance/policy.js";
import { listOptions, type Resource } from "../master/policy.js";

export const datasets = {
  inventory: "inventoryBalances",
  "low-stock": "inventoryBalances",
  movements: "inventoryMovements",
  "purchase-orders": "purchaseOrders",
  "goods-receipts": "goodsReceipts",
  "sales-orders": "salesOrders",
  "goods-issues": "goodsIssues",
} as const satisfies Record<string, Resource>;
export type Dataset = keyof typeof datasets;
export type DocumentDataset = Exclude<
  Dataset,
  "inventory" | "low-stock" | "movements"
>;
export const documentDatasets = [
  "purchase-orders",
  "goods-receipts",
  "sales-orders",
  "goods-issues",
] as const;

export const isDocument = (dataset: Dataset): dataset is DocumentDataset =>
  documentDatasets.some((value) => value === dataset);

export const documentStatus = {
  "purchase-orders": [
    "DRAFT",
    "CONFIRMED",
    "PARTIALLY_RECEIVED",
    "RECEIVED",
    "CANCELLED",
  ],
  "sales-orders": [
    "DRAFT",
    "CONFIRMED",
    "PARTIALLY_FULFILLED",
    "FULFILLED",
    "CANCELLED",
  ],
  "goods-receipts": ["DRAFT", "POSTED", "CANCELLED"],
  "goods-issues": ["DRAFT", "POSTED", "CANCELLED"],
};

export const isPurchase = (dataset: DocumentDataset) =>
  dataset === "purchase-orders" || dataset === "goods-receipts";
export const isOrder = (dataset: DocumentDataset) =>
  dataset === "purchase-orders" || dataset === "sales-orders";

export function financialFields(role: Role, dataset: DocumentDataset) {
  return (
    role === "ADMIN" ||
    role === "MANAGER" ||
    (role === "PURCHASING" && isPurchase(dataset)) ||
    (role === "SALES" && !isPurchase(dataset))
  );
}

export const referenceTypes = [
  "OPENING_STOCK",
  "STOCK_ADJUSTMENT",
  "STOCK_TRANSFER",
  "PURCHASE_RECEIPT",
  "SALES_ISSUE",
];

export function reportFilters(
  dataset: Dataset,
  query: Record<string, unknown>,
) {
  const document = isDocument(dataset);
  const dated = document || dataset === "movements";
  const input = fields(query, [
    "page",
    "pageSize",
    "search",
    ...(dataset !== "low-stock" ? ["warehouseId"] : []),
    ...(document ? ["status", "partyId"] : ["productId"]),
    ...(document && !isOrder(dataset) ? ["orderId"] : []),
    ...(dataset === "movements"
      ? ["movementType", "referenceType", "referenceId"]
      : []),
    ...(dated ? ["startDate", "endDate"] : []),
  ]);
  const { page, pageSize, search } = input;
  const list = listOptions(
    Object.fromEntries(
      Object.entries({ page, pageSize, search }).filter(
        ([, value]) => value !== undefined,
      ),
    ),
  );
  function optionalId(key: string) {
    const value = input[key];
    return value === undefined ? undefined : userId(value).toLowerCase();
  }
  function choice(key: string, allowed: readonly string[]) {
    const value = input[key];
    if (value === undefined) return undefined;
    if (typeof value !== "string" || !allowed.includes(value))
      throw new AuthError(400, "Filter laporan tidak valid.");
    return value;
  }
  const startDate =
    input.startDate === undefined ? undefined : String(input.startDate);
  const endDate =
    input.endDate === undefined ? undefined : String(input.endDate);
  if (startDate !== undefined) calendarDate(input.startDate);
  if (endDate !== undefined) calendarDate(input.endDate);
  if (startDate && endDate && startDate > endDate)
    throw new AuthError(
      400,
      "Tanggal akhir harus setelah atau sama dengan tanggal awal.",
    );
  return {
    ...list,
    startDate,
    endDate,
    warehouseId: optionalId("warehouseId"),
    productId: optionalId("productId"),
    partyId: optionalId("partyId"),
    orderId: optionalId("orderId"),
    referenceId: optionalId("referenceId"),
    status: document ? choice("status", documentStatus[dataset]) : undefined,
    movementType: choice("movementType", ["INCREASE", "DECREASE"]),
    referenceType: choice("referenceType", referenceTypes),
  };
}
export type Filters = ReturnType<typeof reportFilters>;

export function dateConditions(
  filters: Filters,
  column: Prisma.Sql,
  timezone?: string,
) {
  const bound = (date: string, next: boolean) => {
    const day = next
      ? Prisma.sql`(${date}::date + 1)`
      : Prisma.sql`${date}::date`;
    return timezone
      ? Prisma.sql`(${day}::timestamp AT TIME ZONE ${timezone})`
      : day;
  };
  return Prisma.sql`
    ${filters.startDate ? Prisma.sql`AND ${column} >= ${bound(filters.startDate, false)}` : Prisma.empty}
    ${filters.endDate ? Prisma.sql`AND ${column} < ${bound(filters.endDate, true)}` : Prisma.empty}
  `;
}

export const exportLimit = 5000;

export function limitExport(total: number) {
  if (total > exportLimit)
    throw new AuthError(
      422,
      "Ekspor maksimal 5.000 baris. Persempit filter, lalu coba lagi.",
    );
}
