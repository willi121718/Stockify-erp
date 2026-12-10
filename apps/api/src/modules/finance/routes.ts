import type { RequestHandler } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { identityOf, masterRouter, type Auth } from "../master/policy.js";
import { financeFilters } from "./policy.js";
import { financialSummary } from "./service.js";

export function financeRoutes(
  database: PrismaClient,
  auth: Auth,
  origin: string,
  limit: RequestHandler,
) {
  const router = masterRouter("financialSummary", auth, origin);
  router.get("/summary", limit, async (request, response) => {
    const { organizationId, user } = identityOf(response);
    const filters = financeFilters(request.query, user.role);
    response
      .set("Cache-Control", "no-store")
      .json(await financialSummary(database, organizationId, filters));
  });
  return router;
}
