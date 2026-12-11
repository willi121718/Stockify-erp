import { isIP } from "node:net";
import { readDatabaseUrl } from "./db/env.js";

export function readWebOrigin(env: NodeJS.ProcessEnv, production: boolean) {
  const webOrigin =
    env.WEB_ORIGIN ?? (production ? "" : "http://localhost:5173");
  const origin = URL.parse(webOrigin);
  if (
    !origin ||
    !["http:", "https:"].includes(origin.protocol) ||
    webOrigin !== origin.origin ||
    (production && origin.protocol !== "https:")
  ) {
    throw new Error(
      "WEB_ORIGIN harus berupa satu origin HTTP(S) tanpa path dan wajib HTTPS pada production.",
    );
  }
  return origin;
}

export function readServerConfig(env: NodeJS.ProcessEnv = process.env) {
  const production = env.NODE_ENV === "production";
  const portText = env.PORT ?? "3001";
  const port = Number(portText);
  if (!/^\d+$/.test(portText) || port < 1 || port > 65535)
    throw new Error("PORT harus berupa bilangan bulat antara 1 dan 65535.");

  const host = env.HOST ?? (production ? "127.0.0.1" : "localhost");
  if (!isIP(host) && host !== "localhost")
    throw new Error("HOST harus berupa satu alamat IP atau localhost.");

  const webOrigin = readWebOrigin(env, production).origin;

  const proxy = env.TRUST_PROXY?.trim();
  const trustedProxies =
    proxy === "1"
      ? (1 as const)
      : (proxy?.split(",").map((ip) => ip.trim()) ?? []);
  if (
    trustedProxies !== 1 &&
    (trustedProxies.length > 16 || trustedProxies.some((ip) => !isIP(ip)))
  ) {
    throw new Error(
      "TRUST_PROXY harus berisi 1 untuk satu hop ingress atau maksimal 16 alamat IP proxy eksplisit.",
    );
  }

  const databaseUrl = readDatabaseUrl("runtime", env);
  if (production && !databaseUrl)
    throw new Error("DATABASE_URL runtime wajib pada production.");
  if (databaseUrl && env.NODE_TLS_REJECT_UNAUTHORIZED === "0")
    throw new Error("Verifikasi sertifikat TLS wajib untuk koneksi database.");

  const serveWeb = env.SERVE_WEB === "true";
  return {
    host,
    port,
    databaseUrl,
    webOrigin,
    production,
    trustedProxies,
    serveWeb,
  };
}
