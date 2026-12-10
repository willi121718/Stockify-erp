import { Prisma } from "../../generated/prisma/client.js";
import { dateConditions, limitExport, type Filters } from "./policy.js";

type Location = { id: string; code: string; name: string };
type Product = {
  id: string;
  sku: string;
  name: string;
  isActive: boolean;
  unit: Location;
};
export type Balance = {
  id: string;
  product: Product;
  warehouse: Location;
  quantityOnHand: string;
};
export type LowStock = {
  id: string;
  product: Product;
  quantityOnHand: string;
  minimumStock: string;
  shortage: string;
};
export type Movement = Omit<Balance, "quantityOnHand"> & {
  movementType: string;
  quantityBefore: string;
  quantityDelta: string;
  quantityAfter: string;
  postingSequence: number;
  createdAt: Date;
  referenceType: string | null;
  referenceId: string | null;
  referenceLine: string | null;
  actor: { id: string; name: string };
};

const catalog = Prisma.sql`
  jsonb_build_object('id',p.id,'sku',p.sku,'name',p.name,'isActive',p.is_active,
    'unit',jsonb_build_object('id',u.id,'code',u.code,'name',u.name)) AS product
`;
const warehouse = Prisma.sql`jsonb_build_object('id',w.id,'code',w.code,'name',w.name) AS warehouse`;

export async function stockReport(
  tx: Prisma.TransactionClient,
  organizationId: number,
  dataset: "inventory" | "low-stock" | "movements",
  filters: Filters,
  take: number,
  skip: number,
  timezone: string,
  exporting = false,
) {
  const {
    search,
    productId,
    warehouseId,
    referenceType,
    referenceId,
    movementType,
  } = filters;
  const product = Prisma.sql`
    JOIN stockify.unit u ON (u.organization_id,u.id) = (p.organization_id,p.unit_id)
    WHERE p.organization_id = ${organizationId}
    ${productId ? Prisma.sql`AND p.id = ${productId}::uuid` : Prisma.empty}
    ${search ? Prisma.sql`AND (p.sku ILIKE ${"%" + search + "%"} OR p.name ILIKE ${"%" + search + "%"})` : Prisma.empty}
  `;
  const location = Prisma.sql`
    JOIN stockify.product p ON (p.organization_id,p.id) = (s.organization_id,s.product_id)
    JOIN stockify.warehouse w ON (w.organization_id,w.id) = (s.organization_id,s.warehouse_id)
    ${product}
    ${warehouseId ? Prisma.sql`AND s.warehouse_id = ${warehouseId}::uuid` : Prisma.empty}
  `;

  let columns: Prisma.Sql;
  let matching: Prisma.Sql;
  let order: Prisma.Sql;
  if (dataset === "low-stock") {
    columns = Prisma.sql`p.id, ${catalog}, p.minimum_stock::text AS "minimumStock",
      stock.quantity::text AS "quantityOnHand", (p.minimum_stock-stock.quantity)::text AS shortage`;
    matching = Prisma.sql`FROM stockify.product p
      CROSS JOIN LATERAL (
        SELECT coalesce(sum(b.quantity_on_hand),0)::numeric(30,3) AS quantity
        FROM stockify.inventory_balance b
        WHERE (b.organization_id,b.product_id) = (p.organization_id,p.id)
      ) stock ${product}
      AND p.is_active AND stock.quantity < p.minimum_stock`;
    order = Prisma.sql`p.sku, p.id`;
  } else if (dataset === "movements") {
    columns = Prisma.sql`s.id, ${catalog}, ${warehouse}, s.created_at AS "createdAt",
      s.movement_type AS "movementType", s.quantity_delta::text AS "quantityDelta",
      s.quantity_before::text AS "quantityBefore", s.quantity_after::text AS "quantityAfter",
      s.posting_sequence AS "postingSequence", s.reference_type AS "referenceType",
      s.reference_id AS "referenceId", s.reference_line AS "referenceLine",
      (SELECT jsonb_build_object('id',a.id,'name',a.name) FROM stockify."user" a
        WHERE (a.organization_id,a.id) = (s.organization_id,s.performed_by)) AS actor`;
    matching = Prisma.sql`FROM stockify.stock_movement s ${location}
      ${referenceType ? Prisma.sql`AND s.reference_type = ${referenceType}` : Prisma.empty}
      ${referenceId ? Prisma.sql`AND s.reference_id = ${referenceId}` : Prisma.empty}
      ${movementType ? Prisma.sql`AND s.movement_type = ${movementType}::stockify.movement_type` : Prisma.empty}
      ${dateConditions(filters, Prisma.sql`s.created_at`, timezone)}`;
    order = Prisma.sql`s.created_at DESC, s.posting_sequence DESC, s.id DESC`;
  } else {
    columns = Prisma.sql`s.id, ${catalog}, ${warehouse}, s.quantity_on_hand::text AS "quantityOnHand"`;
    matching = Prisma.sql`FROM stockify.inventory_balance s ${location}`;
    order = Prisma.sql`w.code, p.sku, s.id`;
  }

  const [{ total }] = await tx.$queryRaw<
    { total: number }[]
  >`SELECT count(*)::int AS total ${matching}`;
  if (exporting) limitExport(total);
  const items =
    total > skip && take > 0
      ? await tx.$queryRaw<(Balance | LowStock | Movement)[]>`
      SELECT ${columns} ${matching} ORDER BY ${order} LIMIT ${take} OFFSET ${skip}
    `
      : [];
  return { items, total };
}
