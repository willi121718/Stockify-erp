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
  scopedId,
  warehouseInput,
} from "../master/policy.js";

const selected = {
  id: true,
  code: true,
  name: true,
  address: true,
  description: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

export function warehouseRoutes(
  database: PrismaClient,
  auth: Auth,
  origin: string,
) {
  const router = masterRouter("warehouses", auth, origin);

  router.get("/", async (request, response) => {
    const options = listOptions(request.query);
    const where = masterWhere(identityOf(response).organizationId, options);
    const [items, total] = await database.$transaction(
      [
        database.warehouse.findMany({
          where,
          skip: options.skip,
          take: options.pageSize,
          orderBy: [{ code: "asc" }, { id: "asc" }],
          select: selected,
        }),
        database.warehouse.count({ where }),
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
    const item = await database.warehouse.findUnique({
      where,
      select: selected,
    });
    if (!item) throw missing();
    response.json({ item });
  });

  router.post("/", async (request, response) => {
    const { code, name, ...data } = warehouseInput(request.body, true);
    if (!code || !name) throw new AuthError(400, "Kode dan nama wajib diisi.");
    const organizationId = identityOf(response).organizationId;
    try {
      const item = await catalogWrite(database, organizationId, (tx) =>
        tx.warehouse.create({
          data: { ...data, code, name, organizationId },
          select: selected,
        }),
      );
      response.status(201).json({ item });
    } catch (error) {
      throw masterError(error);
    }
  });

  router.patch("/:id", async (request, response) => {
    const data = warehouseInput(request.body, false);
    const organizationId = identityOf(response).organizationId;
    const where = scopedId(organizationId, request.params.id);
    try {
      const item = await catalogWrite(database, organizationId, async (tx) => {
        if (
          data.isActive === false &&
          (await tx.inventoryBalance.findFirst({
            where: {
              organizationId,
              warehouseId: where.id,
              quantityOnHand: { gt: 0 },
            },
            select: { id: true },
          }))
        ) {
          throw new AuthError(409, "Gudang masih memiliki stok positif.");
        }
        return tx.warehouse.update({ where, data, select: selected });
      });
      response.json({ item });
    } catch (error) {
      throw masterError(error);
    }
  });
  return router;
}
