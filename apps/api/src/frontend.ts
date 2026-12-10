import { extname } from "node:path";
import { Router, static as staticFiles, type Response } from "express";

const frontendPolicy = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join("; ");

export function frontendRoutes(root: string) {
  const router = Router();
  const setFrontendHeaders = (response: Response) => {
    response.setHeader("Content-Security-Policy", frontendPolicy);
  };

  router.use(
    staticFiles(root, { redirect: false, setHeaders: setFrontendHeaders }),
  );
  router.get("/{*path}", (request, response, next) => {
    if (
      !request.accepts("html") ||
      extname(request.path) ||
      request.path.startsWith("/assets/")
    ) {
      next();
      return;
    }
    setFrontendHeaders(response);
    response.sendFile("index.html", { root });
  });
  return router;
}
