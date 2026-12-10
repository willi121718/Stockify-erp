import type { RequestHandler } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { AuthError, fields } from "../auth/policy.js";
import { financeFilters } from "../finance/policy.js";
import { financialSummary } from "../finance/service.js";
import {
  identityOf,
  masterPermission,
  masterRouter,
  type Auth,
} from "../master/policy.js";
import { documentReport, type Document } from "./documents.js";
import {
  datasets,
  documentDatasets,
  reportFilters,
  type DocumentDataset,
} from "./policy.js";
import { stockReport } from "./stock.js";

export function dashboardRoutes(
  database: PrismaClient,
  auth: Auth,
  origin: string,
  limit: RequestHandler,
) {
  const router = masterRouter("inventoryBalances", auth, origin);
  router.get("/", limit, async (request, response) => {
    const {
      organizationId,
      user: { role },
    } = identityOf(response);
    const financial = masterPermission(role, "financialSummary", false);
    const query = financial ? financeFilters(request.query, role) : null;
    if (!financial) fields(request.query, []);
    const purchase =
      role === "ADMIN" || role === "MANAGER" || role === "PURCHASING";
    const sales = role === "ADMIN" || role === "MANAGER" || role === "SALES";
    const warehouse = role === "WAREHOUSE";
    const availability = role === "PURCHASING" || role === "SALES";

    const operational = await database.$transaction(
      async (tx) => {
        const organization = await tx.organization.findUnique({
          where: { id: organizationId },
          select: { timezone: true },
        });
        if (!organization)
          throw new AuthError(404, "Organisasi tidak ditemukan.");
        const { timezone } = organization;
        const activeProducts = await tx.product.count({
          where: { organizationId, isActive: true },
        });
        const lowStock = await stockReport(
          tx,
          organizationId,
          "low-stock",
          reportFilters("low-stock", {}),
          5,
          0,
          timezone,
        );
        const recent: (Document & { dataset: DocumentDataset })[] = [];
        for (const dataset of documentDatasets) {
          if (!masterPermission(role, datasets[dataset], false)) continue;
          const { items } = await documentReport(
            tx,
            organizationId,
            dataset,
            reportFilters(dataset, {}),
            3,
            0,
            timezone,
            false,
            { recent: true },
          );
          recent.push(...items.map((item) => ({ ...item, dataset })));
        }
        return {
          timezone,
          activeProducts,
          lowStock,
          recent: recent
            .sort(
              (a, b) =>
                b.createdAt.getTime() - a.createdAt.getTime() ||
                b.id.localeCompare(a.id),
            )
            .slice(0, 10),
          ...(purchase && {
            openPurchaseOrders: await tx.purchaseOrder.count({
              where: {
                organizationId,
                status: { in: ["CONFIRMED", "PARTIALLY_RECEIVED"] },
              },
            }),
          }),
          ...(sales && {
            openSalesOrders: await tx.salesOrder.count({
              where: {
                organizationId,
                status: { in: ["CONFIRMED", "PARTIALLY_FULFILLED"] },
              },
            }),
          }),
          ...(warehouse && {
            activeWarehouses: await tx.warehouse.count({
              where: { organizationId, isActive: true },
            }),
            pending: {
              adjustments: await tx.stockAdjustment.count({
                where: { organizationId, status: "DRAFT" },
              }),
              transfers: await tx.stockTransfer.count({
                where: { organizationId, status: "DRAFT" },
              }),
              receipts: await tx.goodsReceipt.count({
                where: { organizationId, status: "DRAFT" },
              }),
              issues: await tx.goodsIssue.count({
                where: { organizationId, status: "DRAFT" },
              }),
            },
            movements: (
              await stockReport(
                tx,
                organizationId,
                "movements",
                reportFilters("movements", {}),
                5,
                0,
                timezone,
              )
            ).items,
          }),
          ...(availability && {
            availability: (
              await stockReport(
                tx,
                organizationId,
                "inventory",
                reportFilters("inventory", {}),
                5,
                0,
                timezone,
              )
            ).items,
          }),
        };
      },
      { isolationLevel: "RepeatableRead", timeout: 15000 },
    );
    response.set("Cache-Control", "no-store").json({
      ...operational,
      ...(query && {
        financial: await financialSummary(
          database,
          organizationId,
          query,
          true,
        ),
      }),
    });
  });
  return router;
}
