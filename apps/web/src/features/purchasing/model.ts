import type { Role } from "@/features/auth/api";
import type { Reference } from "@/features/master/resources";

export const purchaseRoles = [
  "ADMIN",
  "PURCHASING",
  "WAREHOUSE",
  "MANAGER",
] as const;
export const canReadPurchasing = (role: Role) =>
  purchaseRoles.some((item) => item === role);
export const canEditOrders = (role: Role) =>
  role === "ADMIN" || role === "PURCHASING";
export const canEditReceipts = (role: Role) =>
  role === "ADMIN" || role === "WAREHOUSE";
export const ordersPath = "/pembelian";
export const receiptsPath = "/pembelian/penerimaan";
export const orderPath = (id: string) => ordersPath + "/pesanan/" + id;
export const receiptPath = (id: string) => receiptsPath + "/" + id;

export const orderStatuses = {
  DRAFT: "Draf",
  CONFIRMED: "Terkonfirmasi",
  PARTIALLY_RECEIVED: "Diterima sebagian",
  RECEIVED: "Diterima lengkap",
  CANCELLED: "Dibatalkan",
};
export const receiptStatuses = {
  DRAFT: "Draf",
  POSTED: "Terposting",
  CANCELLED: "Dibatalkan",
};
type Actor = { id: string; name: string };
type Header = {
  id: string;
  number: string;
  version: number;
  notes: string | null;
  createdAt: string;
  cancelledAt: string | null;
};
type Location = { supplier: Reference; warehouse: Reference };
type Product = { id: string; sku: string; name: string };
type Line = {
  product: Product;
  unitCode: string;
  unitName: string;
  unitPrice?: string;
};
export type OrderLine = Line & {
  orderedQuantity: string;
  receivedQuantity: string;
  remainingQuantity: string;
  subtotal?: string;
};
type ReceiptLink = {
  id: string;
  number: string;
  postedAt: string;
  status: "POSTED";
  deliveryRef: string | null;
};
export type Order = Header &
  Location & {
    status: keyof typeof orderStatuses;
    orderDate: string;
    expectedDeliveryDate: string | null;
    totalAmount?: string;
    confirmedAt: string | null;
  };
export type OrderDetail = Order & {
  items: OrderLine[];
  receipts: ReceiptLink[];
  creator: Actor;
  confirmer: Actor | null;
  canceller: Actor | null;
};
export type Receipt = Header & {
  status: keyof typeof receiptStatuses;
  deliveryRef: string | null;
  postedAt: string | null;
  order: Location & { id: string; number: string };
};
export type ReceiptDetail = Receipt & {
  items: (Line & {
    receivedQuantity: string;
    movement: {
      id: string;
      operationId: string;
      postingSequence: number;
    } | null;
  })[];
  creator: Actor;
  poster: Actor | null;
  canceller: Actor | null;
};

export function exactUnits(value: string, scale: 2 | 3) {
  const [whole, fraction = ""] = value.split(".");
  if (
    !/^(?:0|[1-9]\d*)$/.test(whole) ||
    whole.length > 18 - scale ||
    fraction.length > scale ||
    (value.includes(".") && !/^\d+$/.test(fraction)) ||
    value.split(".").length > 2
  )
    return undefined;
  return BigInt(whole + fraction.padEnd(scale, "0"));
}

export function lineMoney(quantity: string, price: string) {
  const units = exactUnits(quantity, 3);
  const cents = exactUnits(price, 2);
  if (units === undefined || units === 0n || cents === undefined)
    return undefined;
  return (units * cents + 500n) / 1000n;
}

export function moneyString(cents: bigint) {
  return String(cents / 100n) + "." + String(cents % 100n).padStart(2, "0");
}
export const decimalLabel = (value: string) => value.replace(".", ",");
export const stockDateTime = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});
export const displayTime = (value: string) =>
  stockDateTime.format(new Date(value)) + " WIB";
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
