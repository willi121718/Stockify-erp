import type { Role } from "@/features/auth/api";
import { operations } from "@/features/inventory/operation-types";
import {
  orderPath as purchasePath,
  orderStatuses as purchaseStatuses,
  receiptPath,
  receiptStatuses,
} from "@/features/purchasing/model";
import {
  orderPath as salesPath,
  orderStatuses as salesStatuses,
  issuePath,
  issueStatuses,
} from "@/features/sales/model";

export const reportsPath = "/laporan";
export const reports = {
  inventory: { label: "Saldo stok" },
  "low-stock": { label: "Stok rendah" },
  movements: { label: "Mutasi stok" },
  "purchase-orders": {
    label: "Pesanan pembelian",
    statuses: purchaseStatuses,
    path: purchasePath,
    party: "suppliers",
  },
  "goods-receipts": {
    label: "Penerimaan pembelian",
    statuses: receiptStatuses,
    path: receiptPath,
    party: "suppliers",
  },
  "sales-orders": {
    label: "Pesanan penjualan",
    statuses: salesStatuses,
    path: salesPath,
    party: "customers",
  },
  "goods-issues": {
    label: "Pengeluaran penjualan",
    statuses: issueStatuses,
    path: issuePath,
    party: "customers",
  },
} as const;
export type Dataset = keyof typeof reports;
export type DocumentDataset = Exclude<
  Dataset,
  "inventory" | "low-stock" | "movements"
>;
export const datasetNames = Object.keys(reports) as Dataset[];
export const reportPath = (dataset: Dataset) => reportsPath + "/" + dataset;
export const isOrder = (dataset: Dataset) =>
  dataset === "purchase-orders" || dataset === "sales-orders";

export function canReadReport(role: Role, dataset: Dataset) {
  if (dataset === "inventory" || dataset === "low-stock") return true;
  if (role === "ADMIN" || role === "MANAGER" || role === "WAREHOUSE")
    return true;
  if (dataset === "movements") return false;
  return role === "PURCHASING"
    ? reports[dataset].party === "suppliers"
    : role === "SALES" && reports[dataset].party === "customers";
}

type Location = { id: string; code: string; name: string };
type Product = {
  id: string;
  sku: string;
  name: string;
  isActive: boolean;
  unit: Location;
};
export type Balance = {
  id: string;
  product: Product;
  warehouse: Location;
  quantityOnHand: string;
};
export type LowStock = {
  id: string;
  product: Product;
  quantityOnHand: string;
  minimumStock: string;
  shortage: string;
};
export type Movement = Omit<Balance, "quantityOnHand"> & {
  movementType: string;
  quantityBefore: string;
  quantityDelta: string;
  quantityAfter: string;
  postingSequence: number;
  createdAt: string;
  referenceType: string | null;
  referenceId: string | null;
  referenceLine: string | null;
  actor: { name: string };
};
export type Document = {
  id: string;
  number: string;
  status: string;
  party: Location;
  warehouse: Location;
  createdAt: string;
  orderDate?: string;
  confirmedAt?: string | null;
  postedAt?: string | null;
  order?: { id: string; number: string };
  reference?: string | null;
  completedLines?: number;
  lineCount?: number;
  lines?: { sku: string; name: string; unit: string; quantity: string }[];
  totalAmount?: string;
  allocatedAmount?: string | null;
};
export type ReportRow = Balance | LowStock | Movement | Document;
export const decimal = (value: string) => value.replace(".", ",");
export const time = (value: string | null | undefined, timezone: string) =>
  value
    ? new Intl.DateTimeFormat("id-ID", {
        timeZone: timezone,
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value))
    : "—";
export const movementLabels: Record<string, string> = {
  OPENING_STOCK: "Stok awal",
  STOCK_ADJUSTMENT: "Penyesuaian stok",
  STOCK_TRANSFER: "Transfer gudang",
  PURCHASE_RECEIPT: "Penerimaan pembelian",
  SALES_ISSUE: "Pengeluaran penjualan",
};
export const statusLabel = (dataset: DocumentDataset, status: string) =>
  (reports[dataset].statuses as Record<string, string>)[status] ?? status;
export function movementSource({ referenceType, referenceId }: Movement) {
  if (!referenceId || !referenceType) return null;
  if (referenceType === "PURCHASE_RECEIPT")
    return {
      path: receiptPath(referenceId),
      label: "GR-" + referenceId.toUpperCase(),
    };
  if (referenceType === "SALES_ISSUE")
    return {
      path: issuePath(referenceId),
      label: "GI-" + referenceId.toUpperCase(),
    };
  const operation = operations.find(({ type }) => type === referenceType);
  return operation
    ? {
        path: operation.path + "/" + referenceId,
        label: operation.label + " · " + referenceId,
      }
    : null;
}
