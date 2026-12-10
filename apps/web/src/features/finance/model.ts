import type { Role } from "@/features/auth/api";

export const financePath = "/laporan/ringkasan-keuangan";
export const financeTitle = "Ringkasan Keuangan";
export const financeRoles = [
  "ADMIN",
  "MANAGER",
  "PURCHASING",
  "SALES",
] as const;
export const canReadFinance = (role: Role) =>
  financeRoles.some((value) => value === role);

export type Period = { startDate: string; endDate: string };
type Amounts = {
  orderValue: string;
  outstandingValue: string;
  hasActivity: boolean;
};
export type Summary = {
  currency: string;
  timezone: string;
  period: Period;
  snapshotAt: string;
  purchase?: Amounts & { receivedValue: string };
  sales?: Amounts & { issuedValue: string };
};
