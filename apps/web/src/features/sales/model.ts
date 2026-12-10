import type { Role } from "@/features/auth/api";
import type { Reference } from "@/features/master/resources";
export {
  exactUnits,
  lineMoney,
  moneyString,
  decimalLabel,
  displayTime,
  today,
} from "@/features/purchasing/model";

export const salesRoles = ["ADMIN", "SALES", "WAREHOUSE", "MANAGER"] as const;
export const canReadSales = (role: Role) =>
  salesRoles.some((item) => item === role);
export const canEditOrders = (role: Role) =>
  role === "ADMIN" || role === "SALES";
export const canEditIssues = (role: Role) =>
  role === "ADMIN" || role === "WAREHOUSE";
export const ordersPath = "/penjualan";
export const issuesPath = "/penjualan/pengeluaran";
export const orderPath = (id: string) => ordersPath + "/pesanan/" + id;
export const issuePath = (id: string) => issuesPath + "/" + id;

export const orderStatuses = {
  DRAFT: "Draf",
  CONFIRMED: "Terkonfirmasi",
  PARTIALLY_FULFILLED: "Terpenuhi sebagian",
  FULFILLED: "Terpenuhi lengkap",
  CANCELLED: "Dibatalkan",
};
export const issueStatuses = {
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
type Location = { customer: Reference; warehouse: Reference };
type Product = { id: string; sku: string; name: string };
type Line = {
  product: Product;
  unitCode: string;
  unitName: string;
  unitPrice?: string;
};
export type OrderLine = Line & {
  orderedQuantity: string;
  issuedQuantity: string;
  remainingQuantity: string;
  availableQuantity: string;
  subtotal?: string;
};
type IssueLink = {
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
  issues: IssueLink[];
  creator: Actor;
  confirmer: Actor | null;
  canceller: Actor | null;
};
export type Issue = Header & {
  status: keyof typeof issueStatuses;
  deliveryRef: string | null;
  postedAt: string | null;
  order: Location & { id: string; number: string };
};
export type IssueDetail = Issue & {
  items: (Line & {
    issuedQuantity: string;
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
