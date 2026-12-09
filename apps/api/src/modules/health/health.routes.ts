import { Router } from "express";

export const healthRoutes = Router();

healthRoutes.get("/health", (_request, response) => {
  response.set("Cache-Control", "no-store");
  response.status(200).json({ status: "ok", service: "stockify-api" });
});
