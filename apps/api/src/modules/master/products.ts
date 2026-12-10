import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { AuthError } from "../auth/policy.js";
import {
  type Auth,
  catalogWrite,
  identityOf,
  listOptions,
  masterError,
  masterRouter,
  missing,
  productInput,
  scopedId,
} from "./policy.js";

const lookup = { id: true, code: true, name: true, isActive: true } as const;
const productFields = {
  id: true,
  sku: true,
  name: true,
  categoryId: true,
  unitId: true,
  sellingPrice: true,
  minimumStock: true,
  description: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  category: { select: lookup },
  unit: { select: lookup },
} satisfies Prisma.ProductSelect;

type ProductRow = Prisma.ProductGetPayload<{ select: typeof productFields }> & {
  purchasePrice?: Prisma.Decimal;
};

export function productDto(row: ProductRow, allowPurchasePrice: boolean) {
  const { purchasePrice, sellingPrice, minimumStock, ...fields } = row;
  return {
    ...fields,
    sellingPrice: sellingPrice.toFixed(2),
    minimumStock: minimumStock.toFixed(3),
    ...(allowPurchasePrice && purchasePrice !== undefined
      ? { purchasePrice: purchasePrice.toFixed(2) }
      : {}),
  };
}

async function validateReferences(
  tx: Prisma.TransactionClient,
  organizationId: number,
  categoryId: string,
  unitId: string,
  active: boolean,
) {
  const category = await tx.category.findUnique({
    where: { id: categoryId, organizationId },
    select: { isActive: true },
  });
  const unit = await tx.unit.findUnique({
    where: { id: unitId, organizationId },
    select: { isActive: true },
  });
  if (!category || !unit)
    throw new AuthError(400, "Kategori atau satuan tidak valid.");
  if (active && (!category.isActive || !unit.isActive)) {
    throw new AuthError(
      409,
      "Produk aktif memerlukan kategori dan satuan aktif.",
    );
  }
}

export function productRoutes(
  database: PrismaClient,
  auth: Auth,
  origin: string,
) {
  const router = masterRouter("products", auth, origin);

  router.get("/", async (request, response) => {
    const { organizationId, user } = identityOf(response);
    const options = listOptions(request.query, true);
    const search = { contains: options.search, mode: "insensitive" as const };
    const where = {
      organizationId,
      isActive: options.isActive,
      categoryId: options.categoryId,
      OR: options.search ? [{ sku: search }, { name: search }] : undefined,
    };
    const allowPurchasePrice = user.role !== "SALES";
    const [products, total] = await database.$transaction(
      [
        database.product.findMany({
          where,
          skip: options.skip,
          take: options.pageSize,
          orderBy: [{ sku: "asc" }, { id: "asc" }],
          select: { ...productFields, purchasePrice: allowPurchasePrice },
        }),
        database.product.count({ where }),
      ],
      { isolationLevel: "RepeatableRead" },
    );
    response.json({
      items: products.map((row) => productDto(row, allowPurchasePrice)),
      total,
      page: options.page,
      pageSize: options.pageSize,
    });
  });

  router.get("/:id", async (request, response) => {
    const { organizationId, user } = identityOf(response);
    const allowPurchasePrice = user.role !== "SALES";
    const product = await database.product.findUnique({
      where: scopedId(organizationId, request.params.id),
      select: { ...productFields, purchasePrice: allowPurchasePrice },
    });
    if (!product) throw missing();
    response.json({ item: productDto(product, allowPurchasePrice) });
  });

  router.post("/", async (request, response) => {
    const {
      sku,
      name,
      categoryId,
      unitId,
      purchasePrice,
      sellingPrice,
      minimumStock,
      ...optional
    } = productInput(request.body, true);
    if (
      !sku ||
      !name ||
      !categoryId ||
      !unitId ||
      !purchasePrice ||
      !sellingPrice ||
      !minimumStock
    ) {
      throw new AuthError(400, "Isi seluruh field wajib.");
    }
    const organizationId = identityOf(response).organizationId;
    try {
      const product = await catalogWrite(
        database,
        organizationId,
        async (tx) => {
          await validateReferences(
            tx,
            organizationId,
            categoryId,
            unitId,
            optional.isActive ?? true,
          );
          return tx.product.create({
            data: {
              ...optional,
              organizationId,
              sku,
              name,
              categoryId,
              unitId,
              purchasePrice,
              sellingPrice,
              minimumStock,
            },
            select: { ...productFields, purchasePrice: true },
          });
        },
      );
      response.status(201).json({ item: productDto(product, true) });
    } catch (error) {
      throw masterError(error);
    }
  });

  router.patch("/:id", async (request, response) => {
    const data = productInput(request.body, false);
    const organizationId = identityOf(response).organizationId;
    const where = scopedId(organizationId, request.params.id);
    try {
      const product = await catalogWrite(
        database,
        organizationId,
        async (tx) => {
          const current = await tx.product.findUnique({
            where,
            select: { categoryId: true, unitId: true, isActive: true },
          });
          if (!current) throw missing();
          if (data.unitId && data.unitId.toLowerCase() !== current.unitId) {
            const history = await tx.product.findFirst({
              where: {
                ...where,
                OR: [
                  { balances: { some: { movements: { some: {} } } } },
                  {
                    purchaseItems: {
                      some: { order: { confirmedAt: { not: null } } },
                    },
                  },
                  {
                    salesItems: {
                      some: { order: { confirmedAt: { not: null } } },
                    },
                  },
                ],
              },
              select: { id: true },
            });
            if (history) {
              throw new AuthError(
                409,
                "Satuan dasar produk terkunci oleh riwayat stok atau pesanan terkonfirmasi.",
              );
            }
          }
          if (
            data.isActive === false &&
            (await tx.inventoryBalance.findFirst({
              where: {
                organizationId,
                productId: where.id,
                quantityOnHand: { gt: 0 },
              },
              select: { id: true },
            }))
          ) {
            throw new AuthError(409, "Produk masih memiliki stok positif.");
          }
          await validateReferences(
            tx,
            organizationId,
            data.categoryId ?? current.categoryId,
            data.unitId ?? current.unitId,
            data.isActive ?? current.isActive,
          );
          return tx.product.update({
            where,
            data,
            select: { ...productFields, purchasePrice: true },
          });
        },
      );
      response.json({ item: productDto(product, true) });
    } catch (error) {
      throw masterError(error);
    }
  });
  return router;
}
