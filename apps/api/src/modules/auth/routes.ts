import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { emailAddress, fields, passwordInput } from "./policy.js";
import {
  cookieOptions,
  limitLogin,
  protectOrigin,
  SESSION_AGE,
  SESSION_COOKIE,
  sessionToken,
} from "./security.js";
import { createAuthService } from "./service.js";

export function authRoutes(database: PrismaClient, webOrigin: string) {
  const router = Router();
  const auth = createAuthService(database);
  const cookie = cookieOptions(webOrigin);
  router.use(protectOrigin(webOrigin));

  router.post("/login", limitLogin(), async (request, response) => {
    const body = fields(request.body, ["email", "password"]);
    const { token, user } = await auth.login(
      emailAddress(body.email),
      passwordInput(body.password),
    );
    response
      .cookie(SESSION_COOKIE, token, { ...cookie, maxAge: SESSION_AGE })
      .json({ user });
  });

  router.post("/logout", async (request, response) => {
    await auth.logout(sessionToken(request));
    response.clearCookie(SESSION_COOKIE, cookie).status(204).end();
  });

  router.get("/me", async (request, response) => {
    const { user, organizationId } = await auth.requireSession(
      sessionToken(request),
    );
    const organization = await database.organization.findUnique({
      where: { id: organizationId },
      select: { name: true },
    });
    response.json({ user, organization });
  });

  router.post("/change-password", async (request, response) => {
    await auth.changePassword(sessionToken(request), request.body);
    response.clearCookie(SESSION_COOKIE, cookie).status(204).end();
  });

  return { router, auth };
}
