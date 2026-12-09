import type { PrismaClient } from "../../generated/prisma/client.js";
import { AuthError } from "../auth/policy.js";
import {
  type Auth,
  catalogWrite,
  identityOf,
  listOptions,
  masterError,
  masterRouter,
  masterWhere,
  missing,
  referenceInput,
  scopedId,
} from "./policy.js";

const common = {
  id: true,
  code: true,
  name: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;
const categoryFields = { ...common, description: true } as const;

export function referenceRoutes(
  database: PrismaClient,
  auth: Auth,
  origin: string,
  resource: "categories" | "units",
) {
  const router = masterRouter(resource, auth, origin);
  const category = resource === "categories";

  router.get("/", async (request, response) => {
    const options = listOptions(request.query);
    const where = masterWhere(identityOf(response).organizationId, options);
    const query = {
      where,
      skip: options.skip,
      take: options.pageSize,
      orderBy: [{ code: "asc" }, { id: "asc" }] as const,
    };
    const args = { ...query, orderBy: [...query.orderBy] };
    const [items, total] = category
      ? await database.$transaction(
          [
            database.category.findMany({ ...args, select: categoryFields }),
            database.category.count({ where }),
          ],
          { isolationLevel: "RepeatableRead" },
        )
      : await database.$transaction(
          [
            database.unit.findMany({ ...args, select: common }),
            database.unit.count({ where }),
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
    const item = category
      ? await database.category.findUnique({ where, select: categoryFields })
      : await database.unit.findUnique({ where, select: common });
    if (!item) throw missing();
    response.json({ item });
  });

  router.post("/", async (request, response) => {
    const { code, name, isActive, description } = referenceInput(
      request.body,
      true,
      category,
    );
    if (!code || !name) throw new AuthError(400, "Kode dan nama wajib diisi.");
    const organizationId = identityOf(response).organizationId;
    const data = { organizationId, code, name, isActive };
    try {
      const item = await catalogWrite(database, organizationId, (tx) =>
        category
          ? tx.category.create({
              data: { ...data, description },
              select: categoryFields,
            })
          : tx.unit.create({ data, select: common }),
      );
      response.status(201).json({ item });
    } catch (error) {
      throw masterError(error);
    }
  });

  router.patch("/:id", async (request, response) => {
    const { description, ...data } = referenceInput(
      request.body,
      false,
      category,
    );
    const organizationId = identityOf(response).organizationId;
    const where = scopedId(organizationId, request.params.id);
    try {
      const item = await catalogWrite(database, organizationId, async (tx) => {
        const exists = category
          ? await tx.category.findUnique({ where, select: { id: true } })
          : await tx.unit.findUnique({ where, select: { id: true } });
        if (!exists) throw missing();
        if (
          data.isActive === false &&
          (await tx.product.findFirst({
            where: {
              organizationId,
              isActive: true,
              ...(category ? { categoryId: where.id } : { unitId: where.id }),
            },
            select: { id: true },
          }))
        ) {
          throw new AuthError(
            409,
            "Referensi ini masih digunakan produk aktif.",
          );
        }
        return category
          ? tx.category.update({
              where,
              data: { ...data, description },
              select: categoryFields,
            })
          : tx.unit.update({ where, data, select: common });
      });
      response.json({ item });
    } catch (error) {
      throw masterError(error);
    }
  });
  return router;
}
