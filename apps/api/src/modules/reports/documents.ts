import { Prisma } from "../../generated/prisma/client.js";
import { fulfillmentAmounts, transactionSource } from "../finance/service.js";
import { documentNumber as purchaseNumber } from "../purchasing/policy.js";
import { documentNumber as salesNumber } from "../sales/policy.js";
import {
  dateConditions,
  isOrder,
  isPurchase,
  limitExport,
  type DocumentDataset,
  type Filters,
} from "./policy.js";

type Party = { id: string; code: string; name: string };
type Line = { sku: string; name: string; unit: string; quantity: string };
export type Document = {
  id: string;
  number: string;
  status: string;
  party: Party;
  warehouse: Party;
  createdAt: Date;
  orderDate?: string;
  confirmedAt?: Date | null;
  postedAt?: Date | null;
  order?: { id: string; number: string };
  reference?: string | null;
  completedLines?: number;
  lineCount?: number;
  lines?: Line[];
  totalAmount?: string;
  allocatedAmount?: string | null;
};

export async function documentReport(
  tx: Prisma.TransactionClient,
  organizationId: number,
  dataset: DocumentDataset,
  filters: Filters,
  take: number,
  skip: number,
  timezone: string,
  financial: boolean,
  { recent = false, exporting = false } = {},
) {
  const purchase = isPurchase(dataset);
  const order = isOrder(dataset);
  const side = purchase ? "purchase" : "sales";
  const {
    orders,
    orderItems,
    fulfillment,
    fulfillmentItems,
    orderId,
    fulfillmentId,
    quantity,
  } = transactionSource[side];
  const parties = purchase
    ? Prisma.sql`stockify.supplier`
    : Prisma.sql`stockify.customer`;
  const partyId = purchase
    ? Prisma.sql`o.supplier_id`
    : Prisma.sql`o.customer_id`;
  const reference = Prisma.sql`d.delivery_ref`;
  const prefix = order ? (purchase ? "PO-" : "SO-") : purchase ? "GR-" : "GI-";
  const doc = order ? Prisma.sql`o` : Prisma.sql`d`;
  const match = filters.search ? "%" + filters.search + "%" : "";
  const matching = Prisma.sql`
    FROM ${orders} o
    JOIN ${parties} p ON (p.organization_id,p.id) = (o.organization_id,${partyId})
    JOIN stockify.warehouse w ON (w.organization_id,w.id) = (o.organization_id,o.warehouse_id)
    ${
      order
        ? Prisma.empty
        : Prisma.sql`JOIN ${fulfillment} d
      ON (d.organization_id,d.${orderId}) = (o.organization_id,o.id)`
    }
    WHERE o.organization_id = ${organizationId}
    ${filters.warehouseId ? Prisma.sql`AND o.warehouse_id = ${filters.warehouseId}::uuid` : Prisma.empty}
    ${filters.partyId ? Prisma.sql`AND ${partyId} = ${filters.partyId}::uuid` : Prisma.empty}
    ${filters.status ? Prisma.sql`AND ${doc}.status::text = ${filters.status}` : Prisma.empty}
    ${filters.orderId ? Prisma.sql`AND o.id = ${filters.orderId}::uuid` : Prisma.empty}
    ${
      match
        ? Prisma.sql`AND (
      (${prefix} || ${doc}.id::text) ILIKE ${match}
      OR p.name ILIKE ${match} OR p.code ILIKE ${match}
      ${order ? Prisma.empty : Prisma.sql`OR ${reference} ILIKE ${match}`}
    )`
        : Prisma.empty
    }
    ${
      order
        ? dateConditions(filters, Prisma.sql`o.order_date`)
        : dateConditions(filters, Prisma.sql`d.posted_at`, timezone)
    }
  `;
  const [{ total }] = recent
    ? [{ total: take }]
    : await tx.$queryRaw<
        { total: number }[]
      >`SELECT count(*)::int AS total ${matching}`;
  if (exporting) limitExport(total);
  if (total <= skip || !take) return { items: [], total };

  const columns = order
    ? Prisma.sql`o.order_date::text AS "orderDate",
    o.confirmed_at AS "confirmedAt", counts."lineCount", counts."completedLines"
    ${financial ? Prisma.sql`, o.total_amount::text AS "totalAmount"` : Prisma.empty}`
    : Prisma.sql`o.id AS "parentId", d.posted_at AS "postedAt",
      ${reference} AS reference, details.lines`;
  const orderBy = recent
    ? Prisma.sql`${doc}.created_at DESC`
    : order
      ? Prisma.sql`o.order_date DESC`
      : Prisma.sql`d.posted_at DESC NULLS LAST, d.created_at DESC`;
  const rows = await tx.$queryRaw<
    (Omit<Document, "number"> & { parentId?: string })[]
  >`
    WITH page AS (
      SELECT ${doc}.id ${matching} ORDER BY ${orderBy}, ${doc}.id DESC LIMIT ${take} OFFSET ${skip}
    )
    SELECT ${doc}.id, ${doc}.status, ${doc}.created_at AS "createdAt",
      jsonb_build_object('id',p.id,'code',p.code,'name',p.name) AS party,
      jsonb_build_object('id',w.id,'code',w.code,'name',w.name) AS warehouse, ${columns}
    FROM page
    JOIN ${order ? orders : fulfillment} ${doc} ON ${doc}.id = page.id
      AND ${doc}.organization_id = ${organizationId}
    ${
      order
        ? Prisma.empty
        : Prisma.sql`JOIN ${orders} o
      ON (o.organization_id,o.id) = (d.organization_id,d.${orderId})`
    }
    JOIN ${parties} p ON (p.organization_id,p.id) = (o.organization_id,${partyId})
    JOIN stockify.warehouse w ON (w.organization_id,w.id) = (o.organization_id,o.warehouse_id)
    ${
      order
        ? Prisma.sql`CROSS JOIN LATERAL (
      SELECT count(*)::int AS "lineCount",
        count(*) FILTER (WHERE f.quantity = l.ordered_quantity)::int AS "completedLines"
      FROM ${orderItems} l
      LEFT JOIN LATERAL (
        SELECT sum(i.${quantity}) AS quantity
        FROM ${fulfillmentItems} i JOIN ${fulfillment} f
          ON (f.organization_id,f.id,f.${orderId}) = (i.organization_id,i.${fulfillmentId},i.${orderId})
        WHERE (i.organization_id,i.${orderId},i.product_id) = (l.organization_id,l.${orderId},l.product_id)
          AND f.status = 'POSTED'
      ) f ON true
      WHERE (l.organization_id,l.${orderId}) = (o.organization_id,o.id)
    ) counts`
        : Prisma.sql`CROSS JOIN LATERAL (
      SELECT coalesce(jsonb_agg(jsonb_build_object('sku',p.sku,'name',p.name,
        'unit',l.unit_code,'quantity',i.${quantity}::text) ORDER BY p.sku,p.id),'[]') AS lines
      FROM ${fulfillmentItems} i
      JOIN ${orderItems} l USING (organization_id,${orderId},product_id)
      JOIN stockify.product p ON (p.organization_id,p.id) = (i.organization_id,i.product_id)
      WHERE (i.organization_id,i.${fulfillmentId},i.${orderId}) = (d.organization_id,d.id,d.${orderId})
    ) details`
    }
    ORDER BY ${orderBy}, ${doc}.id DESC
  `;
  const amounts =
    !order && financial
      ? await fulfillmentAmounts(
          tx,
          side,
          organizationId,
          rows.filter(({ status }) => status === "POSTED").map(({ id }) => id),
        )
      : undefined;
  const items: Document[] = rows.map(({ parentId, ...row }) => ({
    ...row,
    number: prefix + row.id.toUpperCase(),
    ...(parentId && {
      order: {
        id: parentId,
        number: purchase
          ? purchaseNumber("orders", parentId)
          : salesNumber("orders", parentId),
      },
    }),
    ...(amounts && { allocatedAmount: amounts.get(row.id) ?? null }),
  }));
  return { items, total };
}
