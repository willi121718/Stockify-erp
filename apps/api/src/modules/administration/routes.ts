import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import {
  AuthError,
  displayName,
  fields,
  requirePermission,
} from "../auth/policy.js";
import { protectOrigin, sessionToken } from "../auth/security.js";
import { identityOf, listOptions, type Auth } from "../master/policy.js";
import { adminWrite } from "../users/routes.js";
import { recordAudit } from "./audit.js";

const organizationFields = {
  name: true,
  currency: true,
  timezone: true,
} as const;

export function administrationRoutes(
  database: PrismaClient,
  auth: Auth,
  origin: string,
  permission: "audit:read" | "settings:manage",
) {
  const router = Router();
  router.use(protectOrigin(origin), async (request, response, next) => {
    const identity = await auth.requireSession(sessionToken(request));
    requirePermission(identity.user, permission);
    response.locals.identity = identity;
    next();
  });

  if (permission === "audit:read") {
    router.get("/", async (request, response) => {
      const { page, pageSize, skip } = listOptions(
        fields(request.query, ["page", "pageSize"]),
      );
      const { organizationId } = identityOf(response);
      const events = await database.securityAudit.findMany({
        where: { organizationId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take: pageSize + 1,
        select: {
          id: true,
          action: true,
          createdAt: true,
          actorId: true,
          targetUserId: true,
          actor: { select: { name: true } },
          targetUser: { select: { name: true } },
        },
      });
      response.json({
        items: events.slice(0, pageSize),
        page,
        hasNext: events.length > pageSize,
      });
    });
  } else {
    router.get("/", async (request, response) => {
      fields(request.query, []);
      const { organizationId } = identityOf(response);
      const organization = await database.organization.findUnique({
        where: { id: organizationId },
        select: organizationFields,
      });
      if (!organization)
        throw new AuthError(404, "Organisasi tidak ditemukan.");
      response.json({ organization });
    });

    router.patch("/", async (request, response) => {
      fields(request.query, []);
      const { name } = fields(request.body, ["name"]);
      const nextName = displayName(name);
      const identity = identityOf(response);
      const where = { id: identity.organizationId };
      const organization = await adminWrite(
        database,
        identity,
        permission,
        async (tx) => {
          const current = await tx.organization.findUnique({
            where,
            select: organizationFields,
          });
          if (!current) throw new AuthError(404, "Organisasi tidak ditemukan.");
          if (current.name === nextName) return current;
          const updated = await tx.organization.update({
            where,
            data: { name: nextName },
            select: organizationFields,
          });
          await recordAudit(
            tx,
            identity.organizationId,
            identity.user.id,
            "ORGANIZATION_NAME_CHANGED",
          );
          return updated;
        },
      );
      response.json({ organization });
    });
  }

  return router;
}
