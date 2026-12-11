import { X509Certificate } from "node:crypto";
import type { RequestListener, ServerResponse } from "node:http";
import { attachDatabasePool } from "@vercel/functions";
import pg from "pg";
import { createApp } from "./app.js";
import { readWebOrigin } from "./config.js";
import { createDatabase, createDatabaseCheck } from "./db/client.js";
import { readDatabaseUrl } from "./db/env.js";

function reject(response: ServerResponse, status: number) {
  response.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
  });
  response.end(
    JSON.stringify({ status: "unavailable", service: "stockify-api" }),
  );
}

export function createVercelHandler(
  env: NodeJS.ProcessEnv = process.env,
): RequestListener {
  if (env.VERCEL !== "1" || env.VERCEL_ENV !== "production") {
    return (_request, response) => reject(response, 503);
  }

  let origin: URL;
  let app: ReturnType<typeof createApp>;
  try {
    if (env.DIRECT_URL || env.NODE_TLS_REJECT_UNAUTHORIZED === "0") {
      throw new Error("Konfigurasi runtime Vercel tidak valid.");
    }
    origin = readWebOrigin(env, true);
    const url = readDatabaseUrl("transaction-runtime", env);
    if (!url) throw new Error("DATABASE_URL runtime wajib.");
    const databaseUrl = new URL(url);
    const ca = Buffer.from(env.DATABASE_CA_BASE64 ?? "", "base64").toString(
      "utf8",
    );
    const certificate = new X509Certificate(ca);
    if (
      !certificate.ca ||
      Date.parse(certificate.validFrom) > Date.now() ||
      Date.parse(certificate.validTo) <= Date.now()
    ) {
      throw new Error("CA database tidak valid.");
    }

    // pg replaces the explicit ssl object when the URI contains sslmode.
    databaseUrl.search = "";
    const pool = new pg.Pool({
      connectionString: databaseUrl.href,
      ssl: { ca, rejectUnauthorized: true },
      max: 1,
      idleTimeoutMillis: 5_000,
      connectionTimeoutMillis: 5_000,
      query_timeout: 2_000,
    });
    attachDatabasePool(pool);
    const database = createDatabase(pool);
    app = createApp(origin.origin, createDatabaseCheck(database), database, {
      production: true,
      trustedProxies: 1,
    });
  } catch {
    console.error("Konfigurasi API Vercel tidak valid.");
    return (_request, response) => reject(response, 503);
  }

  return (request, response) => {
    if (request.headers.host !== origin.host) return reject(response, 421);
    app(request, response);
  };
}

export default createVercelHandler();
