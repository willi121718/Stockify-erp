import type { RequestHandler } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { AuthError } from "../auth/policy.js";
import { identityOf, masterRouter, type Auth } from "../master/policy.js";
import { exportCsv } from "./csv.js";
import { documentReport } from "./documents.js";
import {
  datasets,
  exportLimit,
  financialFields,
  isDocument,
  reportFilters,
  type Dataset,
} from "./policy.js";
import { stockReport } from "./stock.js";

export function reportRoutes(
  database: PrismaClient,
  auth: Auth,
  origin: string,
  dataset: Dataset,
  limits: { read: RequestHandler; export: RequestHandler },
) {
  const router = masterRouter(datasets[dataset], auth, origin);
  const read =
    (exporting: boolean): RequestHandler =>
    async (request, response) => {
      const { organizationId, user } = identityOf(response);
      const filters = reportFilters(dataset, request.query);
      const financial =
        isDocument(dataset) && financialFields(user.role, dataset);
      const result = await database.$transaction(
        async (tx) => {
          const organization = await tx.organization.findUnique({
            where: { id: organizationId },
            select: { timezone: true },
          });
          if (!organization)
            throw new AuthError(404, "Organisasi tidak ditemukan.");
          const take = exporting ? exportLimit : filters.pageSize;
          const skip = exporting ? 0 : filters.skip;
          const { timezone } = organization;
          const result = isDocument(dataset)
            ? await documentReport(
                tx,
                organizationId,
                dataset,
                filters,
                take,
                skip,
                timezone,
                financial,
                { exporting },
              )
            : await stockReport(
                tx,
                organizationId,
                dataset,
                filters,
                take,
                skip,
                timezone,
                exporting,
              );
          return { ...result, timezone };
        },
        {
          isolationLevel: "RepeatableRead",
          timeout: exporting ? 30000 : 10000,
        },
      );

      response.set("Cache-Control", "no-store");
      if (exporting) {
        response
          .attachment(`stockify-${dataset}.csv`)
          .type("text/csv")
          .send(exportCsv(dataset, result.items, financial));
        return;
      }
      response.json({
        ...result,
        page: filters.page,
        pageSize: filters.pageSize,
      });
    };
  router.get("/", limits.read, read(false));
  router.get("/export", limits.export, read(true));
  return router;
}
