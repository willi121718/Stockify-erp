import type { Role } from "@/features/auth/api";
import type { Reference } from "@/features/master/resources";

export const operationReadRoles = ["ADMIN", "WAREHOUSE", "MANAGER"] as const;
export const canReadOperations = (role: Role) =>
  operationReadRoles.some((allowed) => allowed === role);
export const canWriteOperations = (role: Role) =>
  role === "ADMIN" || role === "WAREHOUSE";

export const operations = [
  {
    type: "OPENING_STOCK",
    label: "Stok Awal",
    path: "/stok-awal",
    short: "SA",
    resource: "adjustments",
  },
  {
    type: "STOCK_ADJUSTMENT",
    label: "Penyesuaian Stok",
    path: "/penyesuaian-stok",
    short: "PS",
    resource: "adjustments",
  },
  {
    type: "STOCK_TRANSFER",
    label: "Transfer Gudang",
    path: "/transfer-gudang",
    short: "TG",
    resource: "transfers",
  },
] as const;
export type Operation = (typeof operations)[number];
export type OperationType = Operation["type"];
export type DocumentStatus = "DRAFT" | "POSTED" | "CANCELLED";
export const statusLabels: Record<DocumentStatus, string> = {
  DRAFT: "Draf",
  POSTED: "Terposting",
  CANCELLED: "Dibatalkan",
};

export type ProductReference = {
  id: string;
  sku: string;
  name: string;
  isActive: boolean;
  unit: Reference;
};
type Snapshot = {
  expectedQuantity: string;
  expectedSequence: number;
};
export type DocumentLine =
  | { product: ProductReference; quantity: string }
  | ({ product: ProductReference; countedQuantity: string } & Snapshot);
export type StockDocument = {
  id: string;
  operationType: OperationType;
  status: DocumentStatus;
  version: number;
  reason?: string;
  notes: string | null;
  warehouse?: Reference;
  sourceWarehouse?: Reference;
  destinationWarehouse?: Reference;
  createdAt: string;
  postedAt: string | null;
  cancelledAt: string | null;
  creator: { id: string; name: string };
  poster: { id: string; name: string } | null;
  canceller: { id: string; name: string } | null;
};
export type DocumentDetails = StockDocument & { items: DocumentLine[] };

export const formatStock = (value: string) => value.replace(".", ",");
export const stockDate = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});
