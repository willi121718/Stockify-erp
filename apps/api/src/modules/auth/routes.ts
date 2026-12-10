import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { AuthError, emailAddress, fields, passwordInput } from "./policy.js";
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
  let activeLogins = 0;

  router.post("/login", limitLogin(), async (request, response) => {
    const body = fields(request.body, ["email", "password"]);
    const email = emailAddress(body.email);
    const password = passwordInput(body.password);
    if (activeLogins >= 4) {
      response.set("Retry-After", "1");
      throw new AuthError(429, "Terlalu banyak percobaan. Coba lagi nanti.");
    }
    activeLogins++;
    try {
      const { token, user } = await auth.login(email, password);
      response
        .cookie(SESSION_COOKIE, token, { ...cookie, maxAge: SESSION_AGE })
        .json({ user });
    } finally {
      activeLogins--;
    }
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
