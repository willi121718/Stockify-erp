import type { RequestHandler } from "express";
import { AuthError } from "./modules/auth/policy.js";

export type HttpSecurity = {
  production?: boolean;
  trustedProxies?: string[] | 1;
};

export function protectHttp(production: boolean): RequestHandler {
  return (request, response, next) => {
    response.set({
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    });
    if (production) {
      const probe =
        (request.method === "GET" || request.method === "HEAD") &&
        ["/api/health", "/api/ready"].includes(request.path);
      if (!request.secure && !probe)
        throw new AuthError(400, "HTTPS wajib pada production.");
      if (request.secure)
        response.set("Strict-Transport-Security", "max-age=31536000");
    }
    if (request.url.length > 4096)
      throw new AuthError(414, "URL permintaan terlalu panjang.");
    next();
  };
}
