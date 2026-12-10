import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { readServerConfig } from "../src/config.js";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import { hashToken } from "../src/modules/auth/security.js";

const origin = "https://stockify.example.test";
const ref = "abcdefghijklmnopqrst";
const samplePassword = "fixture-canary-4321";
const settings = {
  NODE_ENV: "production",
  WEB_ORIGIN: origin,
  SUPABASE_PROJECT_REF: ref,
  DATABASE_URL: `postgresql://stockify_runtime:${samplePassword}@db.${ref}.supabase.co:5432/postgres?schema=stockify&sslmode=verify-full`,
};
const userId = "11111111-1111-4111-8111-111111111111";
const token = "3".repeat(64);
const cookie = "stockify_session=" + token;

async function serve<T>(
  app: ReturnType<typeof createApp>,
  test: (url: string) => Promise<T>,
) {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    return await test(
      `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    );
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

describe("konfigurasi produksi", () => {
  it("mewajibkan deployment HTTPS dan kredensial runtime saja", () => {
    expect(readServerConfig(settings)).toMatchObject({
      production: true,
      host: "127.0.0.1",
      trustedProxies: [],
      webOrigin: origin,
      databaseUrl: settings.DATABASE_URL,
    });
    for (const bad of [
      { DATABASE_URL: undefined },
      { WEB_ORIGIN: undefined },
      { WEB_ORIGIN: "http://example.test" },
      { WEB_ORIGIN: origin + "/path" },
      { WEB_ORIGIN: "https://name:credential@example.test" },
      { TRUST_PROXY: "true" },
      { TRUST_PROXY: "10.0.0.0/8" },
      { TRUST_PROXY: "192.0.2.1," },
      { HOST: "*" },
      { PORT: "0" },
      { NODE_TLS_REJECT_UNAUTHORIZED: "0" },
    ]) {
      expect(() => readServerConfig({ ...settings, ...bad })).toThrow();
    }
    expect(
      readServerConfig({ ...settings, TRUST_PROXY: "127.0.0.1, ::1" })
        .trustedProxies,
    ).toEqual(["127.0.0.1", "::1"]);
    try {
      readServerConfig({
        ...settings,
        DATABASE_URL: settings.DATABASE_URL.replace("verify-full", "prefer"),
      });
      expect.unreachable("Koneksi TLS lemah diterima");
    } catch (error) {
      expect(String(error)).toContain("verify-full");
      expect(String(error)).not.toContain(samplePassword);
    }
  });
});

describe("batas HTTP", () => {
  it("menerima probe minimal dan menolak metadata proxy tak tepercaya", async () => {
    await serve(
      createApp(origin, async () => {}, undefined, { production: true }),
      async (url) => {
        const health = await fetch(url + "/api/health");
        expect(health.status).toBe(200);
        expect(health.headers.get("x-frame-options")).toBe("DENY");
        expect(health.headers.get("x-content-type-options")).toBe("nosniff");
        expect(health.headers.get("referrer-policy")).toBe("no-referrer");
        expect(health.headers.get("content-security-policy")).toContain(
          "frame-ancestors 'none'",
        );
        expect(health.headers.get("x-powered-by")).toBeNull();
        expect(health.headers.get("cache-control")).toBe("no-store");
        const untrusted = await fetch(url + "/api/users", {
          headers: { "X-Forwarded-Proto": "https" },
        });
        expect(untrusted.status).toBe(400);
        expect(untrusted.headers.get("strict-transport-security")).toBeNull();
      },
    );
  });

  it("menyajikan HSTS melalui proxy tepercaya dan membatasi query sebelum routing", async () => {
    const error = async () => {
      throw new Error(samplePassword);
    };
    await serve(
      createApp(origin, error, undefined, {
        production: true,
        trustedProxies: ["127.0.0.1"],
      }),
      async (url) => {
        const headers = { "X-Forwarded-Proto": "https", Origin: origin };
        const ready = await fetch(url + "/api/ready", { headers });
        expect(ready.status).toBe(503);
        expect(await ready.json()).toEqual({
          service: "stockify-api",
          status: "unavailable",
        });
        expect(ready.headers.get("strict-transport-security")).toBe(
          "max-age=31536000",
        );
        expect(ready.headers.get("access-control-allow-origin")).toBe(origin);
        expect(ready.headers.get("access-control-allow-credentials")).toBe(
          "true",
        );
        expect(
          (await fetch(url + "/api/ready?" + "k".repeat(4096), { headers }))
            .status,
        ).toBe(414);
        const deniedOrigin = await fetch(url + "/api/ready", {
          headers: { ...headers, Origin: "https://separate.example.test" },
        });
        expect(
          deniedOrigin.headers.get("access-control-allow-origin"),
        ).toBeNull();
      },
    );
  });

  it("membatasi login yang datang dari alamat socket yang sama", async () => {
    await serve(
      createApp(origin, undefined, {} as PrismaClient),
      async (url) => {
        for (let index = 0; index < 11; index++) {
          const response = await fetch(url + "/api/auth/login", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Origin: origin,
              "X-Forwarded-For": `192.0.2.${index + 1}`,
            },
            body: "{}",
          });
          expect(response.status).toBe(index < 10 ? 400 : 429);
        }
      },
    );
  });
});

function fixture(
  role: "ADMIN" | "WAREHOUSE" | "MANAGER",
  mustChangePassword = false,
) {
  const event = vi.fn<
    (...args: [TemplateStringsArray, ...unknown[]]) => Promise<number>
  >(async () => 1);
  const update = vi.fn(async () => ({
    name: "Nama baru",
    currency: "IDR",
    timezone: "Asia/Jakarta",
  }));
  const readReports = vi.fn(async () => [{ total: 0 }]);
  const auditRead = vi.fn(async () => []);
  const current = {
    name: "Nama fixture",
    currency: "IDR",
    timezone: "Asia/Jakarta",
  };
  const identity = {
    id: userId,
    user: { id: userId, role, mustChangePassword, organizationId: 1 },
  };
  const db = {
    session: {
      findUnique: async ({
        where,
      }: {
        where: { tokenHash?: string; id?: string };
      }) =>
        where.id === userId || where.tokenHash === hashToken(token)
          ? identity
          : null,
    },
    organization: { findUnique: async () => current, update },
    securityAudit: { findMany: auditRead },
    $queryRaw: readReports,
    $executeRaw: event,
  };
  const database = {
    ...db,
    $transaction: async (run: (tx: typeof db) => unknown) => run(db),
  } as unknown as PrismaClient;
  return { database, event, update, auditRead, readReports };
}

describe("otorisasi audit, pengaturan, dan laporan", () => {
  it("mengaudit perubahan nama organisasi dan menolak perubahan mata uang", async () => {
    const { database, event, update } = fixture("ADMIN");
    await serve(createApp(origin, undefined, database), async (url) => {
      const headers = {
        Origin: origin,
        "Content-Type": "application/json",
        Cookie: cookie,
      };
      const path = url + "/api/settings/organization";
      expect(
        (
          await fetch(path, {
            method: "PATCH",
            headers,
            body: JSON.stringify({ currency: "USD" }),
          })
        ).status,
      ).toBe(400);
      expect(update).not.toHaveBeenCalled();
      const response = await fetch(path, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ name: "  Nama baru  " }),
      });
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      const auditWrites = event.mock.calls.filter(([query]) =>
        query.join("").includes("INSERT INTO stockify.security_audit"),
      );
      expect(auditWrites).toEqual([
        [
          expect.anything(),
          expect.any(String),
          1,
          userId,
          "ORGANIZATION_NAME_CHANGED",
          null,
        ],
      ]);
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { name: "Nama baru" } }),
      );
      expect((await fetch(url + "/api/audit", { headers })).status).toBe(403);
    });
  });

  it("membatasi pembacaan audit untuk Manager dan menolak filter organisasi client", async () => {
    const { database, auditRead } = fixture("MANAGER");
    await serve(createApp(origin, undefined, database), async (url) => {
      const headers = { Cookie: cookie };
      expect((await fetch(url + "/api/audit")).status).toBe(401);
      expect(
        (await fetch(url + "/api/audit?organizationId=2", { headers })).status,
      ).toBe(400);
      const response = await fetch(url + "/api/audit?pageSize=1", { headers });
      expect(response.status).toBe(200);
      expect(auditRead).toHaveBeenCalledWith(
        expect.objectContaining({ where: { organizationId: 1 }, take: 2 }),
      );
      expect(
        (await fetch(url + "/api/settings/organization", { headers })).status,
      ).toBe(403);
    });
  });

  it("menggunakan satu batas ekspor per akun lintas dataset", async () => {
    const { database, readReports } = fixture("WAREHOUSE");
    await serve(createApp(origin, undefined, database), async (url) => {
      for (let index = 0; index < 11; index++) {
        const dataset = index % 2 ? "inventory" : "low-stock";
        const response = await fetch(`${url}/api/reports/${dataset}/export`, {
          headers: { Cookie: cookie },
        });
        expect(response.status).toBe(index < 10 ? 200 : 429);
      }
      expect(readReports).toHaveBeenCalledTimes(10);
    });
  });
});
