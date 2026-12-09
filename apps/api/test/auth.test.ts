import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import { Role } from "../src/generated/prisma/enums.js";
import {
  emailAddress,
  newPassword,
  requirePermission,
} from "../src/modules/auth/policy.js";
import {
  cookieOptions,
  hashPassword,
  hashToken,
  newSessionToken,
  SESSION_AGE,
  verifyPassword,
} from "../src/modules/auth/security.js";

const origin = "http://localhost:5173";
let server: Server;
let url: string;

beforeAll(async () => {
  // These requests stop before persistence. Cloud integration verifies real sessions.
  server = createApp(origin, undefined, {} as PrismaClient).listen(
    0,
    "127.0.0.1",
  );
  await once(server, "listening");
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  if (server?.listening)
    await new Promise<void>((resolve) => server.close(() => resolve()));
});

function login(body: string, requestOrigin?: string) {
  return fetch(`${url}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(requestOrigin ? { Origin: requestOrigin } : {}),
    },
    body,
  });
}

describe("kontrol autentikasi lokal", () => {
  it("memverifikasi kredensial dengan Argon2id dan parameter yang ditetapkan", async () => {
    const password = "Frasa uji cukup panjang";
    const digest = await hashPassword(password);
    expect(digest.startsWith("$argon2id$v=19$m=19456,t=2,p=1$")).toBe(true);
    expect(await verifyPassword(digest, password)).toBe(true);
    expect(await verifyPassword(digest, "passphrase berbeda")).toBe(false);
  });

  it("memisahkan token acak dari hash yang dipakai database", () => {
    const token = newSessionToken();
    expect(token.length).toBe(64);
    expect(hashToken(token).length).toBe(64);
    expect(hashToken(token) === token || newSessionToken() === token).toBe(
      false,
    );
    expect(SESSION_AGE).toBe(28_800_000);
  });

  it("mengaktifkan Secure untuk origin HTTPS dan mempertahankan atribut cookie", () => {
    expect(cookieOptions("https://erp.example.test")).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/api",
    });
    expect(cookieOptions(origin).secure).toBe(false);
  });

  it("menormalisasi email dan mengizinkan passphrase tanpa aturan komposisi", () => {
    expect(emailAddress("  ADMIN@Example.Test  ")).toBe("admin@example.test");
    expect(newPassword("frasa cukup panjang")).toBe("frasa cukup panjang");
    expect(() => newPassword("singkat")).toThrow();
  });

  it("membatasi admin yang masih memakai password sementara dan empat role lain", () => {
    expect(() =>
      requirePermission(
        { role: Role.ADMIN, mustChangePassword: false },
        "users:manage",
      ),
    ).not.toThrow();
    expect(() =>
      requirePermission(
        { role: Role.ADMIN, mustChangePassword: true },
        "users:manage",
      ),
    ).toThrow();
    for (const role of [
      Role.WAREHOUSE,
      Role.PURCHASING,
      Role.SALES,
      Role.MANAGER,
    ]) {
      expect(() =>
        requirePermission({ role, mustChangePassword: false }, "users:manage"),
      ).toThrow();
    }
    expect(() =>
      requirePermission(
        { role: Role.ADMIN, mustChangePassword: false },
        "unknown",
      ),
    ).toThrow();
  });

  it("menolak login, logout, dan ubah password dari origin lain atau tanpa origin", async () => {
    const crossSite = await login("{}", "https://other.example.test");
    expect(crossSite.status).toBe(403);
    expect(
      crossSite.headers.get("access-control-allow-credentials"),
    ).toBeNull();
    expect(crossSite.headers.get("set-cookie")).toBeNull();
    expect((await login("{}")).status).toBe(403);
    for (const path of ["logout", "change-password"]) {
      const response = await fetch(`${url}/api/auth/${path}`, {
        method: "POST",
        headers: { Origin: "https://other.example.test" },
      });
      expect(response.status).toBe(403);
    }
  });

  it("mengembalikan 401 pada penghentian akses tanpa cookie", async () => {
    for (const path of ["auth/me", "users"])
      expect((await fetch(`${url}/api/${path}`)).status).toBe(401);
  });

  it("membatasi body, menolak field tambahan, dan membatasi percobaan per IP", async () => {
    const tooLarge = await login(
      JSON.stringify({ password: "x".repeat(17_000) }),
      origin,
    );
    expect(tooLarge.status).toBe(413);
    const invalid = await login(
      JSON.stringify({
        email: "user@example.test",
        password: "uji",
        role: "ADMIN",
      }),
      origin,
    );
    expect(invalid.status).toBe(400);
    expect(invalid.headers.get("access-control-allow-credentials")).toBe(
      "true",
    );

    for (let index = 0; index < 9; index++)
      expect((await login("{}", origin)).status).toBe(400);
    const limited = await login("{}", origin);
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).not.toBeNull();
  });
});
