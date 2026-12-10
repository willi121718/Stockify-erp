import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createApp } from "./app.js";
import { readServerConfig } from "./config.js";

let root: string;
let server: ReturnType<ReturnType<typeof createApp>["listen"]>;
let origin: string;
const httpsAtIngress = { "X-Forwarded-Proto": "https" };

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "stockify-web-"));
  await mkdir(join(root, "assets"));
  await writeFile(
    join(root, "index.html"),
    "<!doctype html><title>Stockify</title>",
  );
  await writeFile(
    join(root, "assets", "app.js"),
    "export const loaded = true;",
  );
  const app = createApp(
    "https://erp.example.test",
    async () => true,
    undefined,
    { production: true, trustedProxies: 1 },
    root,
  );
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Listener unavailable");
  origin = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  if (server) {
    server.close();
    await once(server, "close");
  }
  if (root) await rm(root, { recursive: true, force: true });
});

it("serves the built frontend and SPA routes through the HTTPS ingress", async () => {
  for (const path of ["/", "/login", "/laporan/stok"]) {
    const response = await fetch(origin + path, { headers: httpsAtIngress });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(response.headers.get("content-security-policy")).toContain(
      "script-src 'self'",
    );
    expect(response.headers.get("strict-transport-security")).toBe(
      "max-age=31536000",
    );
    expect(await response.text()).toContain("<title>Stockify</title>");
  }
  const asset = await fetch(origin + "/assets/app.js", {
    headers: httpsAtIngress,
  });
  expect(asset.headers.get("content-type")).toContain("javascript");
  expect(await asset.text()).toContain("loaded = true");
});

it("keeps the SPA fallback off API endpoints, missing assets, and mutations", async () => {
  const ready = await fetch(origin + "/api/ready");
  expect(await ready.json()).toEqual({
    status: "ready",
    service: "stockify-api",
  });
  expect(ready.headers.get("content-security-policy")).toContain(
    "default-src 'none'",
  );

  for (const path of [
    "/api/missing",
    "/API/missing",
    "/assets/missing",
    "/missing.js",
  ]) {
    const response = await fetch(origin + path, {
      headers: { ...httpsAtIngress, Accept: "text/html" },
    });
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toContain("application/json");
  }
  const mutation = await fetch(origin + "/laporan/stok", {
    method: "POST",
    headers: httpsAtIngress,
  });
  expect(mutation.status).toBe(404);
  expect((await fetch(origin + "/login")).status).toBe(400);
});

it("keeps proxy trust and Express frontend hosting opt-in", () => {
  expect(readServerConfig({})).toMatchObject({
    trustedProxies: [],
    serveWeb: false,
  });
  expect(
    readServerConfig({ TRUST_PROXY: "1", SERVE_WEB: "true" }),
  ).toMatchObject({
    trustedProxies: 1,
    serveWeb: true,
  });
  expect(
    readServerConfig({ TRUST_PROXY: "127.0.0.1, ::1" }).trustedProxies,
  ).toEqual(["127.0.0.1", "::1"]);
  expect(() => readServerConfig({ TRUST_PROXY: "true" })).toThrow(
    /TRUST_PROXY/,
  );
});
