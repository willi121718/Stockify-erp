import { Router } from "express";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import {
  AuthError,
  displayName,
  emailAddress,
  fields,
  invalidSession,
  newPassword,
  requirePermission,
  userId,
  userRole,
} from "../auth/policy.js";
import { recordAudit } from "../administration/audit.js";
import { hashPassword, protectOrigin, sessionToken } from "../auth/security.js";
import {
  type createAuthService,
  type Identity,
  lockUser,
  publicUser,
  revokeSessions,
} from "../auth/service.js";

export async function lockAdminChanges(tx: Prisma.TransactionClient) {
  // Serialize active-admin changes and bootstrap within the singleton organization.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(873153104, 1)`;
}

function duplicateEmail(error: unknown) {
  if (
    typeof error === "object" &&
    error &&
    "code" in error &&
    error.code === "P2002"
  ) {
    return new AuthError(409, "Email sudah digunakan.");
  }
  return error;
}

export function adminWrite<T>(
  database: PrismaClient,
  identity: Identity,
  permission: "users:manage" | "settings:manage",
  operation: (tx: Prisma.TransactionClient) => Promise<T>,
) {
  return database.$transaction(
    async (tx) => {
      await lockAdminChanges(tx);
      await lockUser(tx, identity.user.id);
      const actor = await tx.session.findUnique({
        where: {
          id: identity.id,
          revokedAt: null,
          expiresAt: { gt: new Date() },
          user: { isActive: true },
        },
        select: { user: { select: { role: true, mustChangePassword: true } } },
      });
      if (!actor) throw invalidSession();
      requirePermission(actor.user, permission);
      return operation(tx);
    },
    { isolationLevel: "ReadCommitted" },
  );
}

export function userRoutes(
  database: PrismaClient,
  auth: ReturnType<typeof createAuthService>,
  webOrigin: string,
) {
  const router = Router();
  router.use(protectOrigin(webOrigin), async (request, response, next) => {
    const identity = await auth.requireSession(sessionToken(request));
    requirePermission(identity.user, "users:manage");
    response.locals.identity = identity;
    next();
  });

  router.get("/", async (_request, response) => {
    const { organizationId } = response.locals.identity as Identity;
    const users = await database.user.findMany({
      where: { organizationId },
      orderBy: { email: "asc" },
      select: publicUser,
    });
    response.json({ users });
  });

  router.post("/", async (request, response) => {
    const body = fields(request.body, ["email", "name", "role", "password"]);
    const email = emailAddress(body.email);
    const name = displayName(body.name);
    const role = userRole(body.role);
    const passwordHash = await hashPassword(newPassword(body.password));

    try {
      const actor = response.locals.identity as Identity;
      const user = await adminWrite(
        database,
        actor,
        "users:manage",
        async (tx) => {
          const created = await tx.user.create({
            data: {
              organizationId: actor.organizationId,
              email,
              name,
              role,
              passwordHash,
              mustChangePassword: true,
            },
            select: publicUser,
          });
          await recordAudit(
            tx,
            actor.organizationId,
            actor.user.id,
            "USER_CREATED",
            created.id,
          );
          return created;
        },
      );
      response.status(201).json({ user });
    } catch (error) {
      throw duplicateEmail(error);
    }
  });

  router.patch("/:id", async (request, response) => {
    const id = userId(request.params.id);
    const body = fields(request.body, ["name", "role", "isActive"]);
    const data: Pick<Prisma.UserUpdateInput, "name" | "role" | "isActive"> = {};
    if ("name" in body) data.name = displayName(body.name);
    if ("role" in body) data.role = userRole(body.role);
    if ("isActive" in body) {
      if (typeof body.isActive !== "boolean")
        throw new AuthError(400, "Status aktif harus berupa boolean.");
      data.isActive = body.isActive;
    }
    if (Object.keys(data).length === 0)
      throw new AuthError(400, "Perubahan pengguna kosong.");

    const actor = response.locals.identity as Identity;
    const user = await adminWrite(
      database,
      actor,
      "users:manage",
      async (tx) => {
        await lockUser(tx, id);
        const current = await tx.user.findUnique({
          where: { organizationId: actor.organizationId, id },
          select: publicUser,
        });
        if (!current) throw new AuthError(404, "Pengguna tidak ditemukan.");
        const removesAdmin =
          current.role === "ADMIN" &&
          current.isActive &&
          ((data.role !== undefined && data.role !== "ADMIN") ||
            data.isActive === false);
        if (
          removesAdmin &&
          (await tx.user.count({
            where: {
              organizationId: actor.organizationId,
              role: "ADMIN",
              isActive: true,
            },
          })) <= 1
        ) {
          throw new AuthError(409, "Admin aktif terakhir harus dipertahankan.");
        }

        const updated = await tx.user.update({
          where: { organizationId: actor.organizationId, id },
          data,
          select: publicUser,
        });
        if (
          updated.role !== current.role ||
          updated.isActive !== current.isActive
        )
          await revokeSessions(tx, id);
        if (updated.name !== current.name)
          await recordAudit(
            tx,
            actor.organizationId,
            actor.user.id,
            "USER_NAME_CHANGED",
            id,
          );
        if (updated.role !== current.role)
          await recordAudit(
            tx,
            actor.organizationId,
            actor.user.id,
            "USER_ROLE_CHANGED",
            id,
          );
        if (updated.isActive !== current.isActive)
          await recordAudit(
            tx,
            actor.organizationId,
            actor.user.id,
            "USER_STATUS_CHANGED",
            id,
          );
        return updated;
      },
    );
    response.json({ user });
  });

  router.post("/:id/reset-password", async (request, response) => {
    const id = userId(request.params.id);
    const body = fields(request.body, ["password"]);
    const passwordHash = await hashPassword(newPassword(body.password));

    const actor = response.locals.identity as Identity;
    await adminWrite(database, actor, "users:manage", async (tx) => {
      await lockUser(tx, id);
      if (
        !(await tx.user.findUnique({
          where: { organizationId: actor.organizationId, id },
          select: { id: true },
        }))
      ) {
        throw new AuthError(404, "Pengguna tidak ditemukan.");
      }
      await tx.user.update({
        where: { organizationId: actor.organizationId, id },
        data: { passwordHash, mustChangePassword: true },
        select: { id: true },
      });
      await revokeSessions(tx, id);
      await recordAudit(
        tx,
        actor.organizationId,
        actor.user.id,
        "USER_PASSWORD_RESET",
        id,
      );
    });
    response.status(204).end();
  });

  return router;
}
