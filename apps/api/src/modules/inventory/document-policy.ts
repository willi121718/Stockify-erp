import { Prisma } from "../../generated/prisma/client.js";
import type {
  AdjustmentType,
  InventoryDocumentStatus,
} from "../../generated/prisma/enums.js";
import { AuthError, fields, userId } from "../auth/policy.js";
import { decimalString, listOptions } from "../master/policy.js";

export type DocumentKind = "adjustments" | "transfers";

export function adjustmentType(value: unknown): AdjustmentType {
  if (value === "OPENING_STOCK" || value === "STOCK_ADJUSTMENT") return value;
  throw new AuthError(400, "Tipe penyesuaian tidak valid.");
}

export function documentStatus(
  value: unknown,
): InventoryDocumentStatus | undefined {
  if (value === undefined || value === "all") return undefined;
  if (value === "DRAFT" || value === "POSTED" || value === "CANCELLED")
    return value;
  throw new AuthError(400, "Status dokumen tidak valid.");
}

export function documentList(
  query: Record<string, unknown>,
  kind: DocumentKind,
) {
  const { status, warehouseId, operationType, ...list } = fields(query, [
    "page",
    "pageSize",
    "search",
    "status",
    "warehouseId",
    ...(kind === "adjustments" ? ["operationType"] : []),
  ]);
  return {
    ...listOptions(list),
    status: documentStatus(status),
    warehouseId: warehouseId === undefined ? undefined : userId(warehouseId),
    operationType:
      operationType === undefined ? undefined : adjustmentType(operationType),
  };
}

function text(value: unknown, max: number, required: boolean) {
  if (!required && (value === undefined || value === null)) return null;
  if (
    typeof value === "string" &&
    value.trim().length <= max &&
    (!required || value.trim())
  ) {
    return value.trim() || null;
  }
  throw new AuthError(
    400,
    required ? "Isi alasan yang valid." : "Catatan tidak valid.",
  );
}

function integer(value: unknown, min: number) {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < min ||
    value > 2147483647
  ) {
    throw new AuthError(400, "Versi dokumen atau urutan stok tidak valid.");
  }
  return value;
}

export function actionVersion(value: unknown) {
  return integer(fields(value, ["version"]).version, 1);
}

function items<T extends { productId: string }>(
  value: unknown,
  parse: (line: unknown) => T,
) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 12) {
    throw new AuthError(400, "Isi 1 sampai 12 baris produk.");
  }
  const rows = value.map(parse);
  if (new Set(rows.map((row) => row.productId)).size !== rows.length) {
    throw new AuthError(400, "Gunakan satu baris per produk.");
  }
  return rows;
}

function positiveQuantity(value: unknown) {
  const quantity = decimalString(value, 3);
  if (new Prisma.Decimal(quantity).isZero())
    throw new AuthError(400, "Kuantitas harus positif.");
  return quantity;
}

export function adjustmentDraft(value: unknown, existing?: AdjustmentType) {
  const input = fields(value, [
    "warehouseId",
    "reason",
    "notes",
    "items",
    existing ? "version" : "operationType",
  ]);
  const type = existing ?? adjustmentType(input.operationType);
  const opening = type === "OPENING_STOCK";
  return {
    version: existing ? integer(input.version, 1) : undefined,
    operationType: type,
    warehouseId: userId(input.warehouseId).toLowerCase(),
    reason: text(input.reason, 240, true)!,
    notes: text(input.notes, 500, false),
    items: items(input.items, (value) => {
      const row = fields(value, [
        "productId",
        "countedQuantity",
        ...(opening ? [] : ["expectedQuantity", "expectedSequence"]),
      ]);
      return {
        productId: userId(row.productId).toLowerCase(),
        countedQuantity: opening
          ? positiveQuantity(row.countedQuantity)
          : decimalString(row.countedQuantity, 3),
        expectedQuantity: opening
          ? "0.000"
          : decimalString(row.expectedQuantity, 3),
        expectedSequence: opening ? 0 : integer(row.expectedSequence, 0),
      };
    }),
  };
}

export function transferDraft(value: unknown, editing: boolean) {
  const input = fields(value, [
    "sourceWarehouseId",
    "destinationWarehouseId",
    "notes",
    "items",
    ...(editing ? ["version"] : []),
  ]);
  const sourceWarehouseId = userId(input.sourceWarehouseId).toLowerCase();
  const destinationWarehouseId = userId(
    input.destinationWarehouseId,
  ).toLowerCase();
  if (sourceWarehouseId === destinationWarehouseId) {
    throw new AuthError(400, "Gudang asal dan tujuan harus berbeda.");
  }
  return {
    version: editing ? integer(input.version, 1) : undefined,
    sourceWarehouseId,
    destinationWarehouseId,
    notes: text(input.notes, 500, false),
    items: items(input.items, (value) => {
      const row = fields(value, ["productId", "quantity"]);
      return {
        productId: userId(row.productId).toLowerCase(),
        quantity: positiveQuantity(row.quantity),
      };
    }),
  };
}

export function checkDraft(
  status: InventoryDocumentStatus,
  expected: number,
  actual: number | undefined,
) {
  if (status !== "DRAFT") throw new AuthError(409, "Dokumen sudah ditutup.");
  if (expected !== actual)
    throw new AuthError(
      409,
      "Dokumen telah berubah. Muat ulang dan tinjau kembali.",
    );
}

export function checkSnapshot(
  expectedQuantity: string | Prisma.Decimal,
  expectedSequence: number,
  quantity: Prisma.Decimal,
  sequence: number,
) {
  if (sequence !== expectedSequence || !quantity.equals(expectedQuantity)) {
    throw new AuthError(
      409,
      "Saldo stok berubah sejak pencatatan. Segarkan saldo dan tinjau hitungan fisik.",
    );
  }
}
