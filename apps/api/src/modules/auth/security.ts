import { createHash, randomBytes } from "node:crypto";
import { Algorithm, hash, verify } from "@node-rs/argon2";
import type { CookieOptions, Request, RequestHandler, Response } from "express";
import { AuthError } from "./policy.js";

export const SESSION_COOKIE = "stockify_session";
export const SESSION_AGE = 8 * 60 * 60 * 1000;

export const hashPassword = (password: string) =>
  hash(password, {
    algorithm: Algorithm.Argon2id,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  });

export const verifyPassword = (digest: string, password: string) =>
  verify(digest, password);
export const newSessionToken = () => randomBytes(32).toString("hex");
export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export function cookieOptions(webOrigin: string): CookieOptions {
  return {
    httpOnly: true,
    secure: webOrigin.startsWith("https://"),
    sameSite: "lax",
    path: "/api",
  };
}

export function sessionToken(request: Request) {
  const matches = request.headers.cookie
    ?.split(";")
    .map((part) => part.trim())
    .filter((part) => part.startsWith(SESSION_COOKIE + "="));
  const token =
    matches?.length === 1
      ? matches[0].slice(SESSION_COOKIE.length + 1)
      : undefined;
  return token && /^[0-9a-f]{64}$/.test(token) ? token : undefined;
}

export function protectOrigin(webOrigin: string): RequestHandler {
  return (request, response, next) => {
    response.set("Cache-Control", "no-store");
    if (
      !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
      request.get("Origin") !== webOrigin
    ) {
      throw new AuthError(403, "Origin permintaan tidak diizinkan.");
    }
    next();
  };
}

export function rateLimit(
  keyOf: (request: Request, response: Response) => string,
  maxAttempts: number,
  now = Date.now,
): RequestHandler {
  const maxClients = 2_000;
  const windowMs = 60_000;
  const attempts = new Map<string, { count: number; until: number }>();

  return (request, response, next) => {
    const key = keyOf(request, response);
    const time = now();
    let window = attempts.get(key);
    if (!window || window.until <= time) {
      if (!window && attempts.size >= maxClients) {
        for (const [client, entry] of attempts) {
          if (entry.until <= time) attempts.delete(client);
        }
      }
      if (!window && attempts.size >= maxClients) {
        response.set("Retry-After", "60");
        throw new AuthError(429, "Terlalu banyak percobaan. Coba lagi nanti.");
      }
      window = { count: 0, until: time + windowMs };
      attempts.set(key, window);
    }
    if (window.count >= maxAttempts) {
      response.set(
        "Retry-After",
        String(Math.ceil((window.until - time) / 1000)),
      );
      throw new AuthError(429, "Terlalu banyak percobaan. Coba lagi nanti.");
    }
    window.count++;
    next();
  };
}

export function limitLogin(now = Date.now) {
  return rateLimit((request) => request.ip ?? "unknown", 10, now);
}
