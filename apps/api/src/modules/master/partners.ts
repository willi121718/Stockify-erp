import type { PrismaClient } from "../../generated/prisma/client.js";
import { AuthError } from "../auth/policy.js";
import {
  type Auth,
  identityOf,
  listOptions,
  masterError,
  masterRouter,
  masterWhere,
  missing,
  partnerInput,
  scopedId,
} from "./policy.js";

const partnerFields = {
  id: true,
  code: true,
  name: true,
  contactName: true,
  email: true,
  phone: true,
  address: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

export function partnerRoutes(
  database: PrismaClient,
  auth: Auth,
  origin: string,
  resource: "suppliers" | "customers",
) {
  const router = masterRouter(resource, auth, origin);
  const supplier = resource === "suppliers";

  router.get("/", async (request, response) => {
    const options = listOptions(request.query);
    const where = masterWhere(identityOf(response).organizationId, options);
    const args = {
      where,
      skip: options.skip,
      take: options.pageSize,
      orderBy: [{ code: "asc" as const }, { id: "asc" as const }],
      select: partnerFields,
    };
    const [items, total] = supplier
      ? await database.$transaction(
          [
            database.supplier.findMany(args),
            database.supplier.count({ where }),
          ],
          { isolationLevel: "RepeatableRead" },
        )
      : await database.$transaction(
          [
            database.customer.findMany(args),
            database.customer.count({ where }),
          ],
          { isolationLevel: "RepeatableRead" },
        );
    response.json({
      items,
      total,
      page: options.page,
      pageSize: options.pageSize,
    });
  });

  router.get("/:id", async (request, response) => {
    const where = scopedId(
      identityOf(response).organizationId,
      request.params.id,
    );
    const item = supplier
      ? await database.supplier.findUnique({ where, select: partnerFields })
      : await database.customer.findUnique({ where, select: partnerFields });
    if (!item) throw missing();
    response.json({ item });
  });

  router.post("/", async (request, response) => {
    const { code, name, ...values } = partnerInput(request.body, true);
    if (!code || !name) throw new AuthError(400, "Kode dan nama wajib diisi.");
    const data = {
      ...values,
      code,
      name,
      organizationId: identityOf(response).organizationId,
    };
    try {
      const item = supplier
        ? await database.supplier.create({ data, select: partnerFields })
        : await database.customer.create({ data, select: partnerFields });
      response.status(201).json({ item });
    } catch (error) {
      throw masterError(error);
    }
  });

  router.patch("/:id", async (request, response) => {
    const where = scopedId(
      identityOf(response).organizationId,
      request.params.id,
    );
    const data = partnerInput(request.body, false);
    try {
      const item = supplier
        ? await database.supplier.update({ where, data, select: partnerFields })
        : await database.customer.update({
            where,
            data,
            select: partnerFields,
          });
      response.json({ item });
    } catch (error) {
      throw masterError(error);
    }
  });
  return router;
}
