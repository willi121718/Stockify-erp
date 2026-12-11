import { X509Certificate } from "node:crypto";
import { once } from "node:events";
import {
  createServer,
  request,
  type RequestListener,
  type Server,
} from "node:http";
import { readFileSync } from "node:fs";
import { rootCertificates } from "node:tls";
import type { PoolConfig } from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createVercelHandler } from "../src/vercel.js";

const mocks = vi.hoisted(() => ({
  pool: vi.fn(function MockPool(
    this: { options: PoolConfig },
    options: PoolConfig,
  ) {
    this.options = options;
  }),
  attach: vi.fn(),
  database: vi.fn(),
  readiness: vi.fn(),
}));

vi.mock("pg", () => ({ default: { Pool: mocks.pool } }));
vi.mock("@vercel/functions", () => ({ attachDatabasePool: mocks.attach }));
vi.mock("../src/db/client.js", () => ({
  createDatabase: mocks.database,
  createDatabaseCheck: () => mocks.readiness,
}));

const domain = "stockify.example.test";
const origin = `https://${domain}`;
const ref = "abcdefghijklmnopqrst";
const ca = rootCertificates.find((pem) => {
  const cert = new X509Certificate(pem);
  return (
    cert.ca &&
    Date.parse(cert.validFrom) <= Date.now() &&
    Date.parse(cert.validTo) > Date.now()
  );
})!;
const pooler = new URL(
  "postgresql://aws-1-ap-northeast-2.pooler.supabase.com:6543/postgres?schema=stockify&sslmode=verify-full",
);
pooler.username = `stockify_runtime.${ref}`;
pooler.password = "synthetic credential";
const settings = {
  VERCEL: "1",
  VERCEL_ENV: "production",
  WEB_ORIGIN: origin,
  SUPABASE_PROJECT_REF: ref,
  DATABASE_URL: pooler.href,
  DATABASE_CA_BASE64: Buffer.from(ca).toString("base64"),
};

describe("Vercel API", () => {
  let server: Server | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.database.mockReturnValue({});
    mocks.readiness.mockResolvedValue(undefined);
  });

  afterEach(async () => {
    if (server) {
      const closed = once(server, "close");
      server.close();
      await closed;
      server = undefined;
    }
    vi.restoreAllMocks();
  });

  async function listen(handler: RequestListener) {
    server = createServer(handler).listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string")
      throw new Error("Listener unavailable");
    return address.port;
  }

  function invoke(port: number, path: string, method = "GET", headers = {}) {
    return new Promise<{
      status?: number;
      headers: Record<string, string | string[] | undefined>;
      body: string;
    }>((resolve, reject) => {
      const call = request(
        {
          host: "127.0.0.1",
          port,
          path,
          method,
          headers: {
            Host: domain,
            "X-Forwarded-Proto": "https",
            "X-Forwarded-For": "192.0.2.5",
            ...headers,
          },
        },
        (response) => {
          let body = "";
          response.setEncoding("utf8").on("data", (chunk: string) => {
            body += chunk;
          });
          response.on("end", () =>
            resolve({
              status: response.statusCode,
              headers: response.headers,
              body,
            }),
          );
        },
      );
      call.on("error", reject);
      call.end();
    });
  }

  it("uses one bounded TLS pool across warm invocations", async () => {
    const handler = createVercelHandler(settings);
    const pool = mocks.pool.mock.instances[0];
    const options = mocks.pool.mock.calls.at(0)?.[0] as {
      connectionString: string;
      max: number;
      idleTimeoutMillis: number;
      ssl: { ca: string; rejectUnauthorized: boolean };
    };
    expect(options.max).toBe(1);
    expect(options.idleTimeoutMillis).toBe(5_000);
    expect(options.ssl).toEqual({ ca, rejectUnauthorized: true });
    expect(new URL(options.connectionString).search).toBe("");
    expect(new URL(options.connectionString).port).toBe("6543");
    expect(mocks.attach).toHaveBeenCalledWith(pool);
    expect(mocks.database).toHaveBeenCalledWith(pool);
    const port = await listen(handler);
    expect((await invoke(port, "/api/health")).status).toBe(200);
    expect((await invoke(port, "/api/ready")).status).toBe(200);
    expect((await invoke(port, "/api/ready")).status).toBe(200);
    expect(mocks.pool).toHaveBeenCalledOnce();
    expect(mocks.readiness).toHaveBeenCalledTimes(2);
    createVercelHandler(settings);
    expect(mocks.pool).toHaveBeenCalledTimes(2);
  });

  it.each([
    { VERCEL_ENV: "preview" },
    { DIRECT_URL: "forbidden in runtime" },
    { WEB_ORIGIN: "http://stockify.example.test" },
    { DATABASE_CA_BASE64: "invalid" },
    { NODE_TLS_REJECT_UNAUTHORIZED: "0" },
    { DATABASE_URL: settings.DATABASE_URL.replace(":6543/", ":5432/") },
  ])(
    "fails closed before creating a pool for unsafe configuration %#",
    async (override) => {
      const port = await listen(
        createVercelHandler({ ...settings, ...override }),
      );
      const result = await invoke(port, "/api/ready");
      expect(result.status).toBe(503);
      expect(result.headers["cache-control"]).toBe("no-store");
      expect(JSON.parse(result.body)).toEqual({
        status: "unavailable",
        service: "stockify-api",
      });
      expect(mocks.pool).not.toHaveBeenCalled();
    },
  );

  it("preserves HTTPS, canonical host, origin restrictions and API JSON", async () => {
    const port = await listen(createVercelHandler(settings));
    expect(
      (
        await invoke(port, "/api/auth/me", "GET", {
          Host: "preview.example.test",
        })
      ).status,
    ).toBe(421);
    expect(
      (
        await invoke(port, "/api/auth/me", "GET", {
          "X-Forwarded-Proto": "http",
        })
      ).status,
    ).toBe(400);
    const unauthenticated = await invoke(port, "/api/auth/me");
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.headers["strict-transport-security"]).toBe(
      "max-age=31536000",
    );
    expect(unauthenticated.headers["cache-control"]).toBe("no-store");
    const denied = await invoke(port, "/api/auth/login", "POST", {
      Origin: "https://other.example.test",
    });
    expect(denied.status).toBe(403);
    expect(denied.headers["access-control-allow-origin"]).toBeUndefined();
    const missing = await invoke(port, "/api/unknown");
    expect(missing.status).toBe(404);
    expect(missing.headers["content-type"]).toMatch(/application\/json/);
  });

  it("keeps the login limit across warm requests", async () => {
    const port = await listen(createVercelHandler(settings));
    for (let attempt = 0; attempt < 10; attempt++) {
      expect(
        (await invoke(port, "/api/auth/login", "POST", { Origin: origin }))
          .status,
      ).toBe(400);
    }
    expect(
      (await invoke(port, "/api/auth/login", "POST", { Origin: origin }))
        .status,
    ).toBe(429);
  });
});

it("routes API before the filesystem and applies SPA fallback only to frontend navigation", () => {
  const config = JSON.parse(
    readFileSync(new URL("../../../vercel.json", import.meta.url), "utf8"),
  );
  const [api, headers, filesystem, fallback] = config.routes;
  const matches = (pattern: string, path: string) =>
    new RegExp(`^${pattern}$`).test(path);
  for (const path of ["/api", "/api/auth/login", "/API/missing.json"])
    expect(matches(api.src, path)).toBe(true);
  expect(api.dest).toBe("/api/stockify");
  expect(headers.headers["Content-Security-Policy"]).toContain(
    "frame-ancestors 'none'",
  );
  expect(filesystem.handle).toBe("filesystem");
  expect(matches(fallback.src, "/")).toBe(true);
  expect(matches(fallback.src, "/laporan/stok")).toBe(true);
  expect(matches(fallback.src, "/assets/missing.js")).toBe(false);
  expect(matches(fallback.src, "/assets/missing")).toBe(false);
  expect(fallback.methods).toEqual(["GET", "HEAD"]);
  expect(fallback.dest).toBe("/index.html");
});
