import { lockCatalogStock } from "../../db/catalog-stock-lock.js";
import { Router, type Response } from "express";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { Role } from "../../generated/prisma/enums.js";
import { AuthError, emailAddress, fields, userId } from "../auth/policy.js";
import { protectOrigin, sessionToken } from "../auth/security.js";
import type { createAuthService, Identity } from "../auth/service.js";

export type Resource =
  | "categories"
  | "units"
  | "products"
  | "suppliers"
  | "customers"
  | "warehouses"
  | "inventoryDocuments"
  | "purchaseOrders"
  | "goodsReceipts"
  | "salesOrders"
  | "goodsIssues"
  | "inventoryBalances"
  | "inventoryMovements"
  | "financialSummary";
export type Auth = ReturnType<typeof createAuthService>;

export function masterPermission(
  role: Role,
  resource: Resource,
  write: boolean,
) {
  if (resource === "financialSummary")
    return (
      !write &&
      (role === "ADMIN" ||
        role === "MANAGER" ||
        role === "PURCHASING" ||
        role === "SALES")
    );
  if (resource === "inventoryBalances")
    return !write && Object.hasOwn(Role, role);
  if (resource === "inventoryMovements")
    return !write && ["ADMIN", "WAREHOUSE", "MANAGER"].includes(role);
  if (resource === "purchaseOrders" || resource === "goodsReceipts") {
    if (role === "ADMIN") return true;
    if (role === "PURCHASING") return !write || resource === "purchaseOrders";
    if (role === "WAREHOUSE") return !write || resource === "goodsReceipts";
    return !write && role === "MANAGER";
  }
  if (resource === "salesOrders" || resource === "goodsIssues") {
    if (role === "ADMIN") return true;
    if (role === "SALES") return !write || resource === "salesOrders";
    if (role === "WAREHOUSE") return !write || resource === "goodsIssues";
    return !write && role === "MANAGER";
  }
  if (resource === "inventoryDocuments")
    return (
      role === "ADMIN" || role === "WAREHOUSE" || (!write && role === "MANAGER")
    );
  if (role === "ADMIN") return true;
  if (resource === "suppliers") return role === "PURCHASING";
  if (resource === "customers") return role === "SALES";
  return (
    role === "WAREHOUSE" ||
    (!write &&
      (role === "PURCHASING" || role === "SALES" || role === "MANAGER"))
  );
}

export function masterRouter(resource: Resource, auth: Auth, origin: string) {
  const router = Router();
  router.use(protectOrigin(origin), async (request, response, next) => {
    const identity = await auth.requireSession(sessionToken(request));
    if (identity.user.mustChangePassword) {
      throw new AuthError(403, "Ubah password sementara terlebih dahulu.");
    }
    if (
      !masterPermission(
        identity.user.role,
        resource,
        !["GET", "HEAD"].includes(request.method),
      )
    ) {
      throw new AuthError(403, "Akses ditolak.");
    }
    response.locals.identity = identity;
    next();
  });
  return router;
}

export const identityOf = (response: Response) =>
  response.locals.identity as Identity;

export function scopedId(organizationId: number, value: unknown) {
  return { organizationId, id: userId(value) };
}

export const missing = () => new AuthError(404, "Data master tidak ditemukan.");

function invalid(message: string) {
  return new AuthError(400, message);
}

function stringField(
  value: unknown,
  label: string,
  limit: number,
  optional: true,
): string | null;
function stringField(
  value: unknown,
  label: string,
  limit: number,
  optional?: false,
): string;
function stringField(
  value: unknown,
  label: string,
  limit: number,
  optional = false,
) {
  if (optional && value === null) return null;
  if (typeof value !== "string") throw invalid(`${label} tidak valid.`);
  const text = value.trim();
  if (text.length > limit || (!optional && !text))
    throw invalid(`${label} tidak valid.`);
  return text || null;
}

export function normalizedCode(value: unknown) {
  const code = stringField(value, "Kode atau SKU", 40).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9._-]{0,39}$/.test(code)) {
    throw invalid(
      "Kode atau SKU hanya boleh berisi huruf A–Z, angka, titik, garis bawah, dan tanda hubung.",
    );
  }
  return code;
}

export function decimalString(value: unknown, scale: 2 | 3) {
  const format = new RegExp(
    `^(?:0|[1-9][0-9]{0,${17 - scale}})(?:\\.[0-9]{1,${scale}})?$`,
  );
  if (typeof value !== "string" || value.length > 19 || !format.test(value)) {
    throw invalid(
      `Gunakan desimal nonnegatif dengan titik, maksimal ${scale} angka pecahan.`,
    );
  }
  return value;
}

function active(body: Record<string, unknown>) {
  if (!("isActive" in body)) return undefined;
  if (typeof body.isActive !== "boolean")
    throw invalid("Status aktif harus berupa boolean.");
  return body.isActive;
}

function optionalText(
  body: Record<string, unknown>,
  key: string,
  label: string,
  limit: number,
) {
  return key in body ? stringField(body[key], label, limit, true) : undefined;
}

function masterName(body: Record<string, unknown>) {
  return "name" in body ? stringField(body.name, "Nama", 120) : undefined;
}

function checkedFields(
  value: unknown,
  allowlist: string[],
  creating: boolean,
  required: string[],
) {
  const body = fields(value, allowlist);
  if (
    Object.keys(body).length === 0 ||
    (creating && required.some((key) => !(key in body)))
  ) {
    throw invalid("Isi seluruh field wajib.");
  }
  return body;
}

export function referenceInput(
  value: unknown,
  creating: boolean,
  category: boolean,
) {
  const body = checkedFields(
    value,
    ["code", "name", "isActive", ...(category ? ["description"] : [])],
    creating,
    ["code", "name"],
  );
  return {
    code: "code" in body ? normalizedCode(body.code) : undefined,
    name: masterName(body),
    isActive: active(body),
    description: optionalText(body, "description", "Deskripsi", 500),
  };
}

export function warehouseInput(value: unknown, creating: boolean) {
  const body = checkedFields(
    value,
    ["code", "name", "isActive", "address", "description"],
    creating,
    ["code", "name"],
  );
  return {
    code: "code" in body ? normalizedCode(body.code) : undefined,
    name: masterName(body),
    isActive: active(body),
    address: optionalText(body, "address", "Alamat", 500),
    description: optionalText(body, "description", "Deskripsi", 500),
  };
}

export function partnerInput(value: unknown, creating: boolean) {
  const body = checkedFields(
    value,
    ["code", "name", "isActive", "contactName", "email", "phone", "address"],
    creating,
    ["code", "name"],
  );
  const email = optionalText(body, "email", "Email", 254);
  return {
    code: "code" in body ? normalizedCode(body.code) : undefined,
    name: masterName(body),
    isActive: active(body),
    contactName: optionalText(body, "contactName", "Nama kontak", 120),
    email: email ? emailAddress(email) : email,
    phone: optionalText(body, "phone", "Telepon", 40),
    address: optionalText(body, "address", "Alamat", 500),
  };
}

export function productInput(value: unknown, creating: boolean) {
  const required = [
    "sku",
    "name",
    "categoryId",
    "unitId",
    "purchasePrice",
    "sellingPrice",
    "minimumStock",
  ];
  const body = checkedFields(
    value,
    [...required, "description", "isActive"],
    creating,
    required,
  );
  return {
    sku: "sku" in body ? normalizedCode(body.sku) : undefined,
    name: masterName(body),
    categoryId: "categoryId" in body ? userId(body.categoryId) : undefined,
    unitId: "unitId" in body ? userId(body.unitId) : undefined,
    purchasePrice:
      "purchasePrice" in body
        ? decimalString(body.purchasePrice, 2)
        : undefined,
    sellingPrice:
      "sellingPrice" in body ? decimalString(body.sellingPrice, 2) : undefined,
    minimumStock:
      "minimumStock" in body ? decimalString(body.minimumStock, 3) : undefined,
    description: optionalText(body, "description", "Deskripsi", 500),
    isActive: active(body),
  };
}

export function listOptions(query: Record<string, unknown>, product = false) {
  const body = fields(query, [
    "page",
    "pageSize",
    "search",
    "status",
    ...(product ? ["categoryId"] : []),
  ]);
  function positive(key: string, fallback: number, limit: number) {
    if (!(key in body)) return fallback;
    const value = body[key];
    if (
      typeof value !== "string" ||
      !/^[1-9][0-9]{0,5}$/.test(value) ||
      Number(value) > limit
    ) {
      throw invalid("Pagination tidak valid.");
    }
    return Number(value);
  }
  const page = positive("page", 1, 100_000);
  const pageSize = positive("pageSize", 20, 100);
  const status = body.status ?? "all";
  if (status !== "all" && status !== "active" && status !== "inactive")
    throw invalid("Filter status tidak valid.");
  if (
    body.search !== undefined &&
    (typeof body.search !== "string" || body.search.length > 100)
  ) {
    throw invalid("Pencarian tidak valid.");
  }
  return {
    page,
    pageSize,
    skip: (page - 1) * pageSize,
    isActive: status === "all" ? undefined : status === "active",
    search:
      typeof body.search === "string"
        ? body.search.trim().replace(/[\\%_]/g, "\\$&")
        : "",
    categoryId:
      body.categoryId === undefined ? undefined : userId(body.categoryId),
  };
}

export function masterWhere(
  organizationId: number,
  options: ReturnType<typeof listOptions>,
) {
  const search = { contains: options.search, mode: "insensitive" as const };
  return {
    organizationId,
    isActive: options.isActive,
    OR: options.search ? [{ code: search }, { name: search }] : undefined,
  };
}

export async function catalogWrite<T>(
  database: PrismaClient,
  organizationId: number,
  operation: (tx: Prisma.TransactionClient) => Promise<T>,
) {
  return database.$transaction(
    async (tx) => {
      // All category, unit and product writes serialize by organization.
      await lockCatalogStock(tx, organizationId);
      return operation(tx);
    },
    { isolationLevel: "ReadCommitted" },
  );
}

export function masterError(error: unknown) {
  if (typeof error === "object" && error !== null && "code" in error) {
    if (error.code === "P2002")
      return new AuthError(409, "Kode atau SKU sudah digunakan.");
    if (error.code === "P2003")
      return new AuthError(409, "Referensi data sudah berubah.");
    if (error.code === "P2025") return missing();
  }
  return error;
}
