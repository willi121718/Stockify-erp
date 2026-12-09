import { once } from "node:events";
import type { Server } from "node:http";
import { createServer, type AddressInfo, type Socket } from "node:net";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createDatabase } from "../src/db/client.js";
import { readDatabaseUrl, toPrismaMigrationUrl } from "../src/db/env.js";

const origin = "http://localhost:5173";
const ref = "aaaaaaaaaaaaaaaaaaaa";

function exampleUrl(host: string, user: string, port = 5432) {
  const url = new URL(
    `postgresql://${host}:${port}/postgres?schema=stockify&sslmode=verify-full`,
  );
  url.username = user;
  url.password = "unused-test-placeholder";
  return url;
}

async function serve(app: ReturnType<typeof createApp>) {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    server,
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
  };
}

function close(server: Server) {
  return new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

describe("konfigurasi Supabase", () => {
  it("menerima direct runtime dan session pooler migration dengan identitas yang sama", () => {
    const runtime = exampleUrl(`db.${ref}.supabase.co`, "stockify_runtime");
    const migration = exampleUrl(
      "example.pooler.supabase.com",
      `postgres.${ref}`,
    );
    migration.searchParams.set("sslrootcert", "C:/certs/supabase.cer");
    const env = {
      SUPABASE_PROJECT_REF: ref,
      DATABASE_URL: runtime.href,
      DIRECT_URL: migration.href,
    };

    expect(readDatabaseUrl("runtime", env)).toBe(runtime.href);
    const verified = readDatabaseUrl("migration", env);
    expect(verified).toBe(migration.href);
    const cli = new URL(toPrismaMigrationUrl(verified!));
    expect(cli.searchParams.get("sslmode")).toBe("require");
    expect(cli.searchParams.get("sslaccept")).toBe("strict");
    expect(cli.searchParams.get("sslcert")).toBe("C:/certs/supabase.cer");
    expect(cli.searchParams.has("sslrootcert")).toBe(false);
  });

  it.each([
    [
      "host proyek berbeda",
      () =>
        exampleUrl("db.bbbbbbbbbbbbbbbbbbbb.supabase.co", "stockify_runtime"),
    ],
    [
      "admin sebagai runtime",
      () => exampleUrl(`db.${ref}.supabase.co`, "postgres"),
    ],
    [
      "transaction pooler",
      () =>
        exampleUrl(
          "example.pooler.supabase.com",
          `stockify_runtime.${ref}`,
          6543,
        ),
    ],
    [
      "TLS lemah",
      () => {
        const url = exampleUrl(`db.${ref}.supabase.co`, "stockify_runtime");
        url.searchParams.set("sslmode", "disable");
        return url;
      },
    ],
    [
      "override tujuan melalui query",
      () => {
        const url = exampleUrl(`db.${ref}.supabase.co`, "stockify_runtime");
        url.searchParams.set("host", "other.example");
        return url;
      },
    ],
  ])("menolak %s tanpa mencetak password", (_case, makeUrl) => {
    const url = makeUrl();
    expect(() =>
      readDatabaseUrl("runtime", {
        SUPABASE_PROJECT_REF: ref,
        DATABASE_URL: url.href,
      }),
    ).toThrow(/^DATABASE_URL harus /);
  });

  it("mengizinkan generate dan validasi lokal saat URL belum diisi", () => {
    expect(readDatabaseUrl("migration", { DIRECT_URL: " " })).toBeUndefined();
    expect(readDatabaseUrl("runtime", {})).toBeUndefined();
  });
});

describe("liveness dan readiness", () => {
  it("mengembalikan ready saat pemeriksaan database berhasil", async () => {
    const { server, url } = await serve(createApp(origin, async () => {}));
    try {
      const response = await fetch(`${url}/api/ready`);
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toEqual({
        status: "ready",
        service: "stockify-api",
      });
    } finally {
      await close(server);
    }
  });

  it("mempertahankan health 200 dan memberi ready 503 saat URL kosong", async () => {
    const { server, url } = await serve(createApp(origin));
    try {
      const live = await fetch(`${url}/api/health`);
      const ready = await fetch(`${url}/api/ready`);
      expect(live.status).toBe(200);
      expect(ready.status).toBe(503);
      expect(await ready.json()).toEqual({
        status: "unavailable",
        service: "stockify-api",
      });
    } finally {
      await close(server);
    }
  });

  it("membatasi handshake yang macet melalui adapter tanpa membocorkan error", async () => {
    const sockets = new Set<Socket>();
    const blackhole = createServer((socket) => {
      sockets.add(socket);
      socket.once("close", () => sockets.delete(socket));
    });
    blackhole.listen(0, "127.0.0.1");
    await once(blackhole, "listening");
    const { port } = blackhole.address() as AddressInfo;
    const database = createDatabase(
      exampleUrl("127.0.0.1", "tester", port).href,
    );
    const { server, url } = await serve(
      createApp(origin, () => database.$queryRaw`SELECT 1`),
    );

    try {
      const response = await fetch(`${url}/api/ready`, {
        signal: AbortSignal.timeout(6_000),
      });
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({
        status: "unavailable",
        service: "stockify-api",
      });
    } finally {
      await close(server);
      await database.$disconnect();
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve) => blackhole.close(() => resolve()));
    }
  }, 8_000);
});
