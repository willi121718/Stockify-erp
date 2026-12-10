import { AuthError, fields, userId } from "../auth/policy.js";
import { actionVersion } from "../inventory/document-policy.js";
import { decimalString, listOptions } from "../master/policy.js";

export type SalesKind = "orders" | "issues";
const orderStatuses = [
  "DRAFT",
  "CONFIRMED",
  "PARTIALLY_FULFILLED",
  "FULFILLED",
  "CANCELLED",
] as const;
const issueStatuses = ["DRAFT", "POSTED", "CANCELLED"] as const;
const maxCents = 999999999999999999n;

function fail(message: string): never {
  throw new AuthError(400, message);
}

export function id(value: unknown) {
  return userId(value).toLowerCase();
}

export function checkVersion(actual: number, expected: number) {
  if (actual !== expected)
    throw new AuthError(
      409,
      "Dokumen telah berubah. Muat ulang dan tinjau kembali.",
    );
}

function note(value: unknown, limit: number) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || value.trim().length > limit)
    fail("Keterangan dokumen tidak valid.");
  return value.trim() || null;
}

function parseDate(value: unknown) {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value))
    fail("Gunakan tanggal yang valid.");
  const date = new Date(value + "T00:00:00.000Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value)
    fail("Gunakan tanggal yang valid.");
  return date;
}

export function documentNumber(kind: SalesKind, documentId: string) {
  return (kind === "orders" ? "SO-" : "GI-") + documentId.toUpperCase();
}

function quantity(value: unknown) {
  const text = decimalString(value, 3);
  if (decimalInteger(text, 3) === 0n) fail("Kuantitas harus positif.");
  return text;
}

function decimalInteger(value: string, scale: number) {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(scale, "0"));
}

function money(cents: bigint) {
  if (cents > maxCents) fail("Nilai penjualan melampaui batas nominal.");
  return String(cents / 100n) + "." + String(cents % 100n).padStart(2, "0");
}

function lines<T extends { productId: string }>(
  value: unknown,
  parse: (item: unknown) => T,
) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 12)
    fail("Isi 1 sampai 12 produk.");
  const items = value.map(parse);
  if (new Set(items.map((item) => item.productId)).size !== items.length)
    fail("Gunakan satu baris per produk.");
  return items;
}

export function orderDraft(input: unknown, editing: boolean) {
  const body = fields(input, [
    "customerId",
    "warehouseId",
    "orderDate",
    "expectedDeliveryDate",
    "notes",
    "items",
    ...(editing ? ["version"] : []),
  ]);
  const orderDate = parseDate(body.orderDate);
  const expectedDeliveryDate =
    body.expectedDeliveryDate == null
      ? null
      : parseDate(body.expectedDeliveryDate);
  if (expectedDeliveryDate && expectedDeliveryDate < orderDate)
    fail("Tanggal perkiraan kirim harus sama atau setelah tanggal pesanan.");
  let totalCents = 0n;
  const items = lines(body.items, (value) => {
    const item = fields(value, ["productId", "orderedQuantity", "unitPrice"]);
    const orderedQuantity = quantity(item.orderedQuantity);
    const unitPrice = decimalString(item.unitPrice, 2);
    const lineCents =
      (decimalInteger(orderedQuantity, 3) * decimalInteger(unitPrice, 2) +
        500n) /
      1000n;
    const subtotal = money(lineCents);
    totalCents += lineCents;
    return {
      productId: id(item.productId),
      orderedQuantity,
      unitPrice,
      subtotal,
    };
  });
  return {
    version: editing ? actionVersion({ version: body.version }) : undefined,
    customerId: id(body.customerId),
    warehouseId: id(body.warehouseId),
    orderDate,
    expectedDeliveryDate,
    notes: note(body.notes, 500),
    items,
    totalAmount: money(totalCents),
  };
}

export function issueDraft(input: unknown, editing: boolean) {
  const body = fields(input, [
    "deliveryRef",
    "notes",
    "items",
    editing ? "version" : "salesOrderId",
  ]);
  return {
    version: editing ? actionVersion({ version: body.version }) : undefined,
    salesOrderId: editing ? undefined : id(body.salesOrderId),
    deliveryRef: note(body.deliveryRef, 120),
    notes: note(body.notes, 500),
    items: lines(body.items, (value) => {
      const item = fields(value, ["productId", "issuedQuantity"]);
      return {
        productId: id(item.productId),
        issuedQuantity: quantity(item.issuedQuantity),
      };
    }),
  };
}

export function salesList(query: Record<string, unknown>, kind: SalesKind) {
  const {
    warehouseId,
    customerId,
    dateFrom,
    dateTo,
    status,
    orderId,
    ...rest
  } = fields(query, [
    "page",
    "pageSize",
    "search",
    "warehouseId",
    "customerId",
    "dateFrom",
    "dateTo",
    "status",
    ...(kind === "issues" ? ["orderId"] : []),
  ]);
  const options = listOptions(rest);
  function timestamp(value: unknown, after: boolean) {
    if (value === undefined) return undefined;
    const start = parseDate(value);
    if (kind === "orders") return start;
    return new Date(start.getTime() + (after ? 17 : -7) * 3_600_000);
  }
  const code = options.search.replace(
    kind === "orders" ? /^SO-/i : /^GI-/i,
    "",
  );
  const matchingId =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(code)
      ? code
      : undefined;
  const orderStatus = orderStatuses.find((item) => item === status);
  const issueStatus = issueStatuses.find((item) => item === status);
  if (
    status !== undefined &&
    status !== "all" &&
    !(kind === "orders" ? orderStatus : issueStatus)
  )
    fail("Status penjualan tidak valid.");
  const from = timestamp(dateFrom, false);
  const to = timestamp(dateTo, true);
  if (from && to && (kind === "orders" ? from > to : from >= to))
    fail("Rentang tanggal tidak valid.");
  return {
    ...options,
    matchingId,
    orderStatus,
    issueStatus,
    from,
    to,
    warehouseId: warehouseId === undefined ? undefined : id(warehouseId),
    customerId: customerId === undefined ? undefined : id(customerId),
    orderId: orderId === undefined ? undefined : id(orderId),
  };
}
