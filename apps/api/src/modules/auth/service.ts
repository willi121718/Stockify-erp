import { randomBytes } from "node:crypto";
import { recordAudit } from "../administration/audit.js";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import {
  AuthError,
  fields,
  invalidCredentials,
  invalidSession,
  newPassword,
  passwordInput,
} from "./policy.js";
import {
  hashPassword,
  hashToken,
  newSessionToken,
  SESSION_AGE,
  verifyPassword,
} from "./security.js";

export const publicUser = {
  id: true,
  email: true,
  name: true,
  role: true,
  isActive: true,
  mustChangePassword: true,
} satisfies Prisma.UserSelect;

type Database = PrismaClient | Prisma.TransactionClient;
export type Identity = Awaited<
  ReturnType<ReturnType<typeof createAuthService>["requireSession"]>
>;

function findSession(database: Database, tokenHash: string) {
  return database.session.findUnique({
    where: {
      tokenHash,
      revokedAt: null,
      expiresAt: { gt: new Date() },
      user: { isActive: true },
    },
    select: {
      id: true,
      user: { select: { ...publicUser, organizationId: true } },
    },
  });
}

export async function lockUser(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM stockify."user" WHERE id = ${id}::uuid FOR UPDATE`;
}

export function revokeSessions(tx: Prisma.TransactionClient, userId: string) {
  return tx.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export function createAuthService(database: PrismaClient) {
  const dummyHash = hashPassword(randomBytes(32).toString("hex"));
  void dummyHash.catch(() => {});

  return {
    async requireSession(token: string | undefined) {
      const identity = token
        ? await findSession(database, hashToken(token))
        : null;
      if (!identity) throw invalidSession();
      const { organizationId, ...user } = identity.user;
      return { id: identity.id, user, organizationId };
    },

    async login(email: string, password: string) {
      const template = await dummyHash;
      const candidate = await database.user.findUnique({
        where: { email },
        select: { id: true, passwordHash: true, isActive: true },
      });
      const valid = await verifyPassword(
        candidate?.passwordHash ?? template,
        password,
      );
      if (!candidate?.isActive || !valid) throw invalidCredentials();

      const token = newSessionToken();
      const user = await database.$transaction(async (tx) => {
        await lockUser(tx, candidate.id);
        const current = await tx.user.findUnique({
          where: { id: candidate.id },
          select: { ...publicUser, passwordHash: true },
        });
        if (!current?.isActive) throw invalidCredentials();
        const { passwordHash, ...safeUser } = current;
        if (passwordHash !== candidate.passwordHash) throw invalidCredentials();

        await tx.session.create({
          data: {
            userId: current.id,
            tokenHash: hashToken(token),
            expiresAt: new Date(Date.now() + SESSION_AGE),
          },
          select: { id: true },
        });
        return safeUser;
      });
      return { token, user };
    },

    async logout(token: string | undefined) {
      if (token)
        await database.session.updateMany({
          where: { tokenHash: hashToken(token), revokedAt: null },
          data: { revokedAt: new Date() },
        });
    },

    async changePassword(token: string | undefined, input: unknown) {
      if (!token) throw invalidSession();
      const digest = hashToken(token);
      const identity = await findSession(database, digest);
      if (!identity) throw invalidSession();
      const body = fields(input, ["currentPassword", "newPassword"]);
      const previous = passwordInput(body.currentPassword);
      const replacement = newPassword(body.newPassword);
      const candidate = await database.user.findUniqueOrThrow({
        where: { id: identity.user.id },
        select: { passwordHash: true },
      });
      if (!(await verifyPassword(candidate.passwordHash, previous))) {
        throw new AuthError(400, "Password lama salah.");
      }
      if (previous === replacement)
        throw new AuthError(400, "Gunakan password baru yang berbeda.");
      const passwordHash = await hashPassword(replacement);

      await database.$transaction(async (tx) => {
        await lockUser(tx, identity.user.id);
        if (!(await findSession(tx, digest))) throw invalidSession();
        const current = await tx.user.findUniqueOrThrow({
          where: { id: identity.user.id },
          select: { passwordHash: true },
        });
        if (current.passwordHash !== candidate.passwordHash)
          throw invalidSession();

        await tx.user.update({
          where: { id: identity.user.id },
          data: { passwordHash, mustChangePassword: false },
          select: { id: true },
        });
        await revokeSessions(tx, identity.user.id);
        await recordAudit(
          tx,
          identity.user.organizationId,
          identity.user.id,
          "PASSWORD_CHANGED",
          identity.user.id,
        );
      });
    },
  };
}
