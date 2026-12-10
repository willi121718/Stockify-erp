import type { Role } from "../../generated/prisma/enums.js";
import { AuthError, fields } from "../auth/policy.js";

export type FinanceScope = "purchase" | "sales" | "combined";
const maxDays = 366;
const dayMillis = 86_400_000;

export function calendarDate(value: unknown) {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) {
    throw new AuthError(400, "Tanggal harus menggunakan format YYYY-MM-DD.");
  }
  const date = new Date(value + "T00:00:00.000Z");
  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new AuthError(400, "Tanggal kalender tidak valid.");
  }
  return date.getTime();
}

export function financeFilters(input: unknown, role: Role) {
  const {
    startDate,
    endDate,
    scope: requested,
  } = fields(input, ["startDate", "endDate", "scope"]);
  const allowed =
    role === "ADMIN" || role === "MANAGER"
      ? "combined"
      : role === "PURCHASING"
        ? "purchase"
        : role === "SALES"
          ? "sales"
          : null;
  const scope = requested ?? allowed;
  if (!allowed) throw new AuthError(403, "Akses ditolak.");
  if (scope !== "purchase" && scope !== "sales" && scope !== "combined") {
    throw new AuthError(400, "Cakupan ringkasan tidak valid.");
  }
  if (allowed !== "combined" && scope !== allowed) {
    throw new AuthError(403, "Cakupan ringkasan tidak diizinkan.");
  }
  if (startDate === undefined && endDate === undefined) {
    return { scope, startDate: null, endDate: null } as const;
  }
  const start = calendarDate(startDate);
  const end = calendarDate(endDate);
  if (end < start || (end - start) / dayMillis + 1 > maxDays) {
    throw new AuthError(
      400,
      "Rentang periode harus berurutan dan maksimal 366 hari.",
    );
  }
  return {
    scope,
    startDate: String(startDate),
    endDate: String(endDate),
  } as const;
}
