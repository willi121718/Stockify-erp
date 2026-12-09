import { once } from "node:events";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

const webOrigin = "http://localhost:5173";
let server: Server;
let apiUrl: string;

beforeAll(async () => {
  server = createApp(webOrigin).listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  apiUrl = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  if (server?.listening) {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

describe("Stockify API", () => {
  it("mengembalikan HTTP 200 dan kontrak health", async () => {
    const response = await fetch(`${apiUrl}/api/health`);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      status: "ok",
      service: "stockify-api",
    });
  });

  it("mengembalikan JSON 404 untuk endpoint yang tidak tersedia", async () => {
    const response = await fetch(`${apiUrl}/api/tidak-ada`);

    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({
      error: "Endpoint tidak ditemukan.",
    });
  });

  it("mengizinkan origin frontend yang dikonfigurasi", async () => {
    const response = await fetch(`${apiUrl}/api/health`, {
      headers: { Origin: webOrigin },
    });

    expect(response.headers.get("access-control-allow-origin")).toBe(webOrigin);
  });

  it("tidak memberi izin CORS ke origin lain", async () => {
    const response = await fetch(`${apiUrl}/api/health`, {
      headers: { Origin: "http://localhost:4173" },
    });

    expect(response.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("menangani JSON yang rusak sebagai kesalahan request", async () => {
    const response = await fetch(`${apiUrl}/api/health`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{",
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "JSON tidak valid." });
  });
});
