import type { Balance, LowStock, Movement } from "./stock.js";
import type { Document } from "./documents.js";
import { isDocument, isOrder, type Dataset } from "./policy.js";

type Cell = string | number | Date | null | undefined | { decimal: string };
const decimal = (value?: string | null) =>
  value == null ? null : { decimal: value };
type Column<T> = readonly [header: string, read: (item: T) => Cell];

const product: Column<Balance | LowStock | Movement>[] = [
  ["sku", ({ product }) => product.sku],
  ["product", ({ product }) => product.name],
  ["unit", ({ product }) => product.unit.code],
];
const location: Column<Balance | Movement>[] = [
  ["warehouse_code", ({ warehouse }) => warehouse.code],
  ["warehouse", ({ warehouse }) => warehouse.name],
];
const inventory: Column<Balance>[] = [
  ...product,
  ...location,
  ["quantity_on_hand", (row) => decimal(row.quantityOnHand)],
  [
    "product_status",
    ({ product }) => (product.isActive ? "active" : "inactive"),
  ],
];
const alerts: Column<LowStock>[] = [
  ...product,
  ["quantity_on_hand", (row) => decimal(row.quantityOnHand)],
  ["minimum_stock", (row) => decimal(row.minimumStock)],
  ["shortage", (row) => decimal(row.shortage)],
];
const movements: Column<Movement>[] = [
  ["posted_at_utc", (row) => row.createdAt],
  ...product,
  ...location,
  ["direction", (row) => row.movementType],
  ["posting_sequence", (row) => row.postingSequence],
  ["quantity_before", (row) => decimal(row.quantityBefore)],
  ["quantity_delta", (row) => decimal(row.quantityDelta)],
  ["quantity_after", (row) => decimal(row.quantityAfter)],
  ["actor", (row) => row.actor.name],
  ["source_type", (row) => row.referenceType],
  ["source_id", (row) => row.referenceId],
  ["source_line", (row) => row.referenceLine],
];
const documents: Column<Document>[] = [
  ["number", (row) => row.number],
  ["status", (row) => row.status],
  ["party_code", (row) => row.party.code],
  ["party", (row) => row.party.name],
  ["warehouse_code", (row) => row.warehouse.code],
  ["warehouse", (row) => row.warehouse.name],
];
const orders: Column<Document>[] = [
  ...documents,
  ["order_date", (row) => row.orderDate],
  ["confirmed_at_utc", (row) => row.confirmedAt],
  ["completed_lines", (row) => row.completedLines],
  ["line_count", (row) => row.lineCount],
];
const fulfillment: Column<Document>[] = [
  ...documents,
  ["parent_order", (row) => row.order?.number],
  ["posted_at_utc", (row) => row.postedAt],
  ["created_at_utc", (row) => row.createdAt],
  ["reference", (row) => row.reference],
  [
    "lines",
    (row) =>
      row.lines
        ?.map(({ sku, unit, quantity }) => `${sku}: ${quantity} ${unit}`)
        .join("\n"),
  ],
];

export function csvCell(value: Cell): string {
  if (value == null) return "";
  if (typeof value === "number") return String(value);
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    if (!/^-?\d+(?:\.\d+)?$/.test(value.decimal))
      throw new Error("Invalid decimal");
    return value.decimal;
  }
  const safe =
    /^[\p{White_Space}\p{Cc}\p{Cf}]*[=+\-@]/u.test(value) ||
    /^[\p{Cc}\p{Cf}]/u.test(value)
      ? "'" + value
      : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function encode<T>(columns: Column<T>[], rows: T[]) {
  return (
    "\uFEFF" +
    [
      columns.map(([header]) => header).join(","),
      ...rows.map((row) =>
        columns.map(([, read]) => csvCell(read(row))).join(","),
      ),
      "",
    ].join("\r\n")
  );
}

export function exportCsv(
  dataset: Dataset,
  rows: (Balance | LowStock | Movement | Document)[],
  financial: boolean,
) {
  if (isDocument(dataset)) {
    const order = isOrder(dataset);
    const columns = order ? orders : fulfillment;
    return encode(
      financial
        ? [
            ...columns,
            order
              ? ["order_total_idr", (row) => decimal(row.totalAmount)]
              : ["allocated_value_idr", (row) => decimal(row.allocatedAmount)],
          ]
        : columns,
      rows as Document[],
    );
  }
  if (dataset === "inventory") return encode(inventory, rows as Balance[]);
  if (dataset === "low-stock") return encode(alerts, rows as LowStock[]);
  return encode(movements, rows as Movement[]);
}
