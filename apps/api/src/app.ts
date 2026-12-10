import cors from "cors";
import express, {
  type ErrorRequestHandler,
  type RequestHandler,
} from "express";
import { protectHttp, type HttpSecurity } from "./http-security.js";
import { frontendRoutes } from "./frontend.js";
import { healthRoutes } from "./modules/health/health.routes.js";
import { createReadyRoutes } from "./modules/health/ready.routes.js";

import type { PrismaClient } from "./generated/prisma/client.js";
import { administrationRoutes } from "./modules/administration/routes.js";
import { rateLimit } from "./modules/auth/security.js";
import { identityOf } from "./modules/master/policy.js";
import { AuthError } from "./modules/auth/policy.js";
import { authRoutes } from "./modules/auth/routes.js";
import { referenceRoutes } from "./modules/master/references.js";
import { productRoutes } from "./modules/master/products.js";
import { partnerRoutes } from "./modules/master/partners.js";
import {
  inventoryBalances,
  inventoryMovements,
} from "./modules/inventory/read.js";
import { warehouseRoutes } from "./modules/inventory/warehouses.js";
import { inventoryDocuments } from "./modules/inventory/documents.js";
import { purchasingRoutes } from "./modules/purchasing/routes.js";
import { salesRoutes } from "./modules/sales/routes.js";
import { financeRoutes } from "./modules/finance/routes.js";
import { dashboardRoutes } from "./modules/reports/dashboard.js";
import { reportRoutes } from "./modules/reports/routes.js";
import { datasets, type Dataset } from "./modules/reports/policy.js";
import { userRoutes } from "./modules/users/routes.js";

const handleError: ErrorRequestHandler = (error, _request, response, next) => {
  if (response.headersSent) {
    next(new Error("Terjadi kesalahan pada server."));
    return;
  }

  if (error instanceof AuthError) {
    response.status(error.status).json({ error: error.message });
    return;
  }

  if (
    error?.type === "entity.parse.failed" ||
    error?.type === "request.aborted"
  ) {
    response.status(400).json({ error: "JSON tidak valid." });
    return;
  }

  if (error?.type === "entity.too.large") {
    response.status(413).json({ error: "Payload terlalu besar." });
    return;
  }

  if (
    error?.type === "encoding.unsupported" ||
    error?.type === "charset.unsupported"
  ) {
    response.status(415).json({ error: "Encoding permintaan tidak didukung." });
    return;
  }
  response.status(500).json({ error: "Terjadi kesalahan pada server." });
};

const notFound: RequestHandler = (_request, response) => {
  response.status(404).json({ error: "Endpoint tidak ditemukan." });
};

export function createApp(
  webOrigin: string,
  checkDatabase?: () => Promise<unknown>,
  database?: PrismaClient,
  security: HttpSecurity = {},
  frontendRoot?: string,
) {
  const app = express();
  const proxy = security.trustedProxies;

  app.disable("x-powered-by");
  app.set("trust proxy", proxy === 1 || proxy?.length ? proxy : false);
  app.use(protectHttp(security.production ?? false));
  app.use(
    cors({
      origin: (origin, callback) => callback(null, origin === webOrigin),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "16kb", inflate: false }));
  app.use("/api", healthRoutes, createReadyRoutes(checkDatabase));
  if (database) {
    const { router, auth } = authRoutes(database, webOrigin);
    app.use("/api/auth", router);
    app.use("/api/users", userRoutes(database, auth, webOrigin));
    app.use(
      "/api/audit",
      administrationRoutes(database, auth, webOrigin, "audit:read"),
    );
    app.use(
      "/api/settings/organization",
      administrationRoutes(database, auth, webOrigin, "settings:manage"),
    );
    const reportLimits = {
      read: rateLimit((_request, response) => identityOf(response).user.id, 60),
      export: rateLimit(
        (_request, response) => identityOf(response).user.id,
        10,
      ),
    };
    app.use(
      "/api/finance",
      financeRoutes(database, auth, webOrigin, reportLimits.read),
    );
    app.use(
      "/api/dashboard",
      dashboardRoutes(database, auth, webOrigin, reportLimits.read),
    );
    for (const dataset of Object.keys(datasets) as Dataset[]) {
      app.use(
        "/api/reports/" + dataset,
        reportRoutes(database, auth, webOrigin, dataset, reportLimits),
      );
    }
    app.use(
      "/api/sales/orders",
      salesRoutes(database, auth, webOrigin, "orders"),
    );
    app.use(
      "/api/sales/issues",
      salesRoutes(database, auth, webOrigin, "issues"),
    );
    app.use("/api/warehouses", warehouseRoutes(database, auth, webOrigin));
    app.use(
      "/api/purchasing/orders",
      purchasingRoutes(database, auth, webOrigin, "orders"),
    );
    app.use(
      "/api/purchasing/receipts",
      purchasingRoutes(database, auth, webOrigin, "receipts"),
    );
    app.use(
      "/api/inventory/adjustments",
      inventoryDocuments(database, auth, webOrigin, "adjustments"),
    );
    app.use(
      "/api/inventory/transfers",
      inventoryDocuments(database, auth, webOrigin, "transfers"),
    );
    app.use(
      "/api/inventory/balances",
      inventoryBalances(database, auth, webOrigin),
    );
    app.use(
      "/api/inventory/movements",
      inventoryMovements(database, auth, webOrigin),
    );
    app.use(
      "/api/categories",
      referenceRoutes(database, auth, webOrigin, "categories"),
    );
    app.use("/api/units", referenceRoutes(database, auth, webOrigin, "units"));
    app.use("/api/products", productRoutes(database, auth, webOrigin));
    app.use(
      "/api/suppliers",
      partnerRoutes(database, auth, webOrigin, "suppliers"),
    );
    app.use(
      "/api/customers",
      partnerRoutes(database, auth, webOrigin, "customers"),
    );
  } else {
    app.use(["/api/auth", "/api/users"], (_request, response) => {
      response
        .set("Cache-Control", "no-store")
        .status(503)
        .json({ error: "Autentikasi tidak tersedia." });
    });
  }
  app.use("/api", notFound);
  if (frontendRoot) app.use(frontendRoutes(frontendRoot));
  app.use(notFound);
  app.use(handleError);

  return app;
}
