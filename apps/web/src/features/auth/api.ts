export const roles = [
  "ADMIN",
  "WAREHOUSE",
  "PURCHASING",
  "SALES",
  "MANAGER",
] as const;
export type Role = (typeof roles)[number];
export type User = {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  mustChangePassword: boolean;
};

const base = (
  import.meta.env.VITE_API_URL ??
  (import.meta.env.PROD ? "" : "http://localhost:3001")
).replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function fetchResponse(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const response = await fetch(`${base}/api${path}`, {
    ...init,
    credentials: "include",
    headers: init.body ? { "Content-Type": "application/json" } : undefined,
    cache: "no-store",
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      typeof error?.error === "string" ? error.error : "Permintaan gagal.",
    );
  }
  return response;
}

export async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetchResponse(path, init);
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function requestFile(path: string) {
  return (await fetchResponse(path)).blob();
}

export function formError(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : "Layanan tidak dapat dihubungi. Coba lagi.";
}

export function send<T>(path: string, method: "POST" | "PATCH", data?: object) {
  return request<T>(path, {
    method,
    body: data ? JSON.stringify(data) : undefined,
  });
}
