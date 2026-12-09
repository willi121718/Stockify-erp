import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import { healthRoutes } from "./modules/health/health.routes.js";
import { createReadyRoutes } from "./modules/health/ready.routes.js";

import type { PrismaClient } from "./generated/prisma/client.js";
import { AuthError } from "./modules/auth/policy.js";
import { authRoutes } from "./modules/auth/routes.js";
import { userRoutes } from "./modules/users/routes.js";

const handleError: ErrorRequestHandler = (error, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (error instanceof AuthError) {
    response.status(error.status).json({ error: error.message });
    return;
  }

  if (error?.type === "entity.parse.failed") {
    response.status(400).json({ error: "JSON tidak valid." });
    return;
  }

  if (error?.type === "entity.too.large") {
    response.status(413).json({ error: "Payload terlalu besar." });
    return;
  }

  response.status(500).json({ error: "Terjadi kesalahan pada server." });
};

export function createApp(
  webOrigin: string,
  checkDatabase?: () => Promise<unknown>,
  database?: PrismaClient,
) {
  const app = express();

  app.disable("x-powered-by");
  app.use(
    cors({
      origin: (origin, callback) => callback(null, origin === webOrigin),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "16kb" }));
  app.use("/api", healthRoutes, createReadyRoutes(checkDatabase));
  if (database) {
    const { router, auth } = authRoutes(database, webOrigin);
    app.use("/api/auth", router);
    app.use("/api/users", userRoutes(database, auth, webOrigin));
  } else {
    app.use(["/api/auth", "/api/users"], (_request, response) => {
      response
        .set("Cache-Control", "no-store")
        .status(503)
        .json({ error: "Autentikasi tidak tersedia." });
    });
  }
  app.use((_request, response) => {
    response.status(404).json({ error: "Endpoint tidak ditemukan." });
  });
  app.use(handleError);

  return app;
}
