import { Role } from "../../generated/prisma/enums.js";

export class AuthError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const invalidCredentials = () =>
  new AuthError(401, "Email atau password salah.");
export const invalidSession = () =>
  new AuthError(401, "Sesi tidak valid. Masuk kembali.");

export function fields(
  value: unknown,
  allowed: readonly string[],
): Record<string, unknown> {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !allowed.includes(key))
  ) {
    throw new AuthError(400, "Data permintaan tidak valid.");
  }
  return value as Record<string, unknown>;
}

export function emailAddress(value: unknown) {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (
    email.length > 254 ||
    !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(
      email,
    )
  ) {
    throw new AuthError(400, "Email tidak valid.");
  }
  return email;
}

export function displayName(value: unknown) {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name || name.length > 120)
    throw new AuthError(400, "Nama harus berisi 1–120 karakter.");
  return name;
}

export function passwordInput(value: unknown, minimum = 1) {
  if (typeof value !== "string" || value.length > 256) {
    throw new AuthError(400, "Password tidak memenuhi kebijakan panjang.");
  }
  const length = [...value].length;
  if (length < minimum || length > 128) {
    throw new AuthError(400, "Password tidak memenuhi kebijakan panjang.");
  }
  return value;
}

export const newPassword = (value: unknown) => passwordInput(value, 15);

export function userRole(value: unknown): Role {
  if (typeof value !== "string" || !Object.hasOwn(Role, value)) {
    throw new AuthError(400, "Role tidak valid.");
  }
  return Role[value as keyof typeof Role];
}

export function userId(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
  ) {
    throw new AuthError(400, "ID pengguna tidak valid.");
  }
  return value;
}

const permissions: Record<Role, readonly string[]> = {
  ADMIN: ["users:manage", "settings:manage"],
  WAREHOUSE: [],
  PURCHASING: [],
  SALES: [],
  MANAGER: ["audit:read"],
};

export function requirePermission(
  user: { role: Role; mustChangePassword: boolean },
  permission: string,
) {
  if (user.mustChangePassword)
    throw new AuthError(403, "Ubah password sementara terlebih dahulu.");
  if (!permissions[user.role]?.includes(permission))
    throw new AuthError(403, "Akses ditolak.");
}
