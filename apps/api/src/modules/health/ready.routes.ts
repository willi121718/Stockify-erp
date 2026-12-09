import { Router } from "express";

export function createReadyRoutes(checkDatabase?: () => Promise<unknown>) {
  const routes = Router();

  routes.get("/ready", async (_request, response) => {
    response.set("Cache-Control", "no-store");

    try {
      if (!checkDatabase) {
        response
          .status(503)
          .json({ status: "unavailable", service: "stockify-api" });
        return;
      }
      await checkDatabase();
      response.status(200).json({ status: "ready", service: "stockify-api" });
    } catch {
      response
        .status(503)
        .json({ status: "unavailable", service: "stockify-api" });
    }
  });

  return routes;
}
