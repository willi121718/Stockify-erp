import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import { healthRoutes } from "./modules/health/health.routes.js";
import { createReadyRoutes } from "./modules/health/ready.routes.js";

const handleError: ErrorRequestHandler = (error, _request, response, next) => {
  if (response.headersSent) {
    next(error);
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
) {
  const app = express();

  app.disable("x-powered-by");
  app.use(
    cors({
      origin: (origin, callback) => callback(null, origin === webOrigin),
    }),
  );
  app.use(express.json());
  app.use("/api", healthRoutes, createReadyRoutes(checkDatabase));
  app.use((_request, response) => {
    response.status(404).json({ error: "Endpoint tidak ditemukan." });
  });
  app.use(handleError);

  return app;
}
