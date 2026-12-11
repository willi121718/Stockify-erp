import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import { AuthError } from "../auth/policy.js";
import type { financeFilters } from "./policy.js";

export const transactionSource = {
  purchase: {
    orders: Prisma.sql`stockify.purchase_order`,
    orderItems: Prisma.sql`stockify.purchase_order_item`,
    fulfillment: Prisma.sql`stockify.goods_receipt`,
    fulfillmentItems: Prisma.sql`stockify.goods_receipt_item`,
    orderId: Prisma.sql`purchase_order_id`,
    fulfillmentId: Prisma.sql`receipt_id`,
    quantity: Prisma.sql`received_quantity`,
    open: Prisma.sql`'CONFIRMED','PARTIALLY_RECEIVED'`,
    complete: Prisma.sql`'RECEIVED'`,
    movementType: "PURCHASE_RECEIPT",
    movementSuffix: ":IN",
    sign: 1,
  },
  sales: {
    orders: Prisma.sql`stockify.sales_order`,
    orderItems: Prisma.sql`stockify.sales_order_item`,
    fulfillment: Prisma.sql`stockify.goods_issue`,
    fulfillmentItems: Prisma.sql`stockify.goods_issue_item`,
    orderId: Prisma.sql`sales_order_id`,
    fulfillmentId: Prisma.sql`issue_id`,
    quantity: Prisma.sql`issued_quantity`,
    open: Prisma.sql`'CONFIRMED','PARTIALLY_FULFILLED'`,
    complete: Prisma.sql`'FULFILLED'`,
    movementType: "SALES_ISSUE",
    movementSuffix: ":OUT",
    sign: -1,
  },
};

export type TransactionSide = keyof typeof transactionSource;

function postedAllocations(side: TransactionSide) {
  const {
    fulfillment,
    fulfillmentItems,
    orderId,
    fulfillmentId,
    quantity,
    movementType,
    movementSuffix,
    sign,
  } = transactionSource[side];
  return Prisma.sql`
ordered_history AS (
      SELECT l.order_id, l.product_id, l.unit_price, i.${quantity} AS quantity,
        d.id AS fulfillment_id, d.posted_at, m.posting_sequence,
        sum(i.${quantity}) OVER (
          PARTITION BY l.order_id,l.product_id ORDER BY m.posting_sequence,d.id
          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ) AS cumulative_quantity
      FROM lines l JOIN ${fulfillmentItems} i
        ON (i.organization_id,i.${orderId},i.product_id) = (l.organization_id,l.order_id,l.product_id)
      JOIN ${fulfillment} d
        ON (d.organization_id,d.id,d.${orderId}) = (i.organization_id,i.${fulfillmentId},l.order_id)
      LEFT JOIN stockify.stock_movement m
        ON m.organization_id = l.organization_id
        AND m.operation_id = concat(${movementType}::text, ':', d.id, ':', l.product_id, ${movementSuffix}::text)
        AND m.reference_type = ${movementType} AND m.reference_id = d.id::text
        AND m.reference_line = l.product_id::text AND m.product_id = l.product_id
        AND m.warehouse_id = l.warehouse_id AND m.quantity_delta = i.${quantity} * ${sign}::numeric
      WHERE d.status = 'POSTED'
    ), allocations AS (
      SELECT order_id, product_id, fulfillment_id, quantity, posting_sequence, posted_at,
        round(cumulative_quantity * unit_price, 2)
          - round((cumulative_quantity - quantity) * unit_price, 2) AS amount
      FROM ordered_history
    )
  `;
}

export async function fulfillmentAmounts(
  tx: Prisma.TransactionClient,
  side: TransactionSide,
  organizationId: number,
  ids: string[],
) {
  if (!ids.length) return new Map<string, string>();
  const {
    orders,
    orderItems,
    fulfillment,
    fulfillmentItems,
    orderId,
    fulfillmentId,
  } = transactionSource[side];
  const rows = await tx.$queryRaw<
    { id: string; amount: string; valid: boolean }[]
  >`
    WITH requested AS (
      SELECT id FROM ${fulfillment}
      WHERE organization_id = ${organizationId} AND id = ANY(${ids}::uuid[]) AND status = 'POSTED'
    ), line_keys AS (
      SELECT DISTINCT i.${orderId} AS order_id, i.product_id
      FROM ${fulfillmentItems} i JOIN requested r ON i.${fulfillmentId} = r.id
      WHERE i.organization_id = ${organizationId}
    ), lines AS (
      SELECT l.organization_id, k.order_id, k.product_id, o.warehouse_id, l.unit_price
      FROM line_keys k
      JOIN ${orderItems} l ON (l.${orderId},l.product_id) = (k.order_id,k.product_id)
      JOIN ${orders} o ON (o.organization_id,o.id) = (l.organization_id,k.order_id)
      WHERE l.organization_id = ${organizationId}
    ), ${postedAllocations(side)}, checked AS (
      SELECT *, bool_and(posting_sequence IS NOT NULL)
        OVER (PARTITION BY order_id, product_id) AS valid
      FROM allocations
    )
    SELECT r.id, sum(c.amount)::numeric(30,2)::text AS amount,
      coalesce(bool_and(c.valid), false) AS valid
    FROM requested r LEFT JOIN checked c ON c.fulfillment_id = r.id
    GROUP BY r.id
  `;
  if (rows.length !== ids.length || rows.some(({ valid }) => !valid)) {
    throw new AuthError(409, "Riwayat transaksi perlu diperiksa.");
  }
  return new Map(rows.map(({ id, amount }) => [id, amount]));
}

function trendSeries(source: Prisma.Sql) {
  return Prisma.sql`(SELECT jsonb_agg(jsonb_build_object(
    'date', to_char(bucket, 'YYYY-MM-DD'),
    'value', coalesce(amount,0)::numeric(30,2)::text
  ) ORDER BY bucket)
  FROM bounds b
  CROSS JOIN LATERAL generate_series(
    date_trunc(b.granularity,b.starts_on::timestamp),
    date_trunc(b.granularity,b.ends_on::timestamp),
    ('1 ' || b.granularity)::interval
  ) AS days(bucket)
  LEFT JOIN (${source}) values_by_bucket USING (bucket))`;
}

function aggregate(side: TransactionSide, includeTrend: boolean) {
  const {
    orders,
    orderItems,
    fulfillment,
    fulfillmentItems,
    orderId,
    fulfillmentId,
    open,
    complete,
  } = transactionSource[side];
  return Prisma.sql`
    WITH selected_orders AS (
      SELECT o.id, o.total_amount, o.status IN (${open}) AS is_open,
        o.confirmed_at >= b.starts_at AND o.confirmed_at < b.ends_at AS in_period
      FROM ${orders} o CROSS JOIN bounds b
      WHERE o.organization_id = b.id AND o.status IN (${open},${complete})
        AND (o.status IN (${open}) OR (o.confirmed_at >= b.starts_at AND o.confirmed_at < b.ends_at))
    ), line_keys AS (
      SELECT l.${orderId} AS order_id, l.product_id
      FROM ${orderItems} l JOIN selected_orders o ON o.id = l.${orderId}
      WHERE l.organization_id = (SELECT id FROM bounds)
      UNION
      SELECT i.${orderId}, i.product_id
      FROM ${fulfillment} d CROSS JOIN bounds b JOIN ${fulfillmentItems} i
        ON (i.organization_id,i.${fulfillmentId},i.${orderId}) = (d.organization_id,d.id,d.${orderId})
      WHERE d.organization_id = b.id AND d.status = 'POSTED'
        AND d.posted_at >= b.starts_at AND d.posted_at < b.ends_at
    ), lines AS (
      SELECT l.organization_id, k.order_id, k.product_id, o.warehouse_id,
        l.ordered_quantity, l.unit_price, l.subtotal,
        o.status IN (${open}) AS is_open, o.status IN (${complete}) AS is_complete
      FROM line_keys k JOIN ${orderItems} l ON (l.${orderId},l.product_id) = (k.order_id,k.product_id)
      JOIN ${orders} o ON (o.organization_id,o.id) = (l.organization_id,k.order_id)
      WHERE l.organization_id = (SELECT id FROM bounds)
    ), ${postedAllocations(side)}, period_allocations AS (
      SELECT *, posted_at >= b.starts_at AND posted_at < b.ends_at AS in_period
      FROM allocations CROSS JOIN bounds b
    ), fulfillment_totals AS (
      SELECT order_id, product_id, sum(quantity) AS quantity,
        sum(amount) AS allocated, sum(amount) FILTER (WHERE in_period) AS period_value,
        bool_or(in_period) AS has_activity,
        bool_and(posting_sequence IS NOT NULL) AS valid_references
      FROM period_allocations GROUP BY order_id, product_id
    ), line_totals AS (
      SELECT
        round(coalesce(sum(l.subtotal - coalesce(f.allocated,0)) FILTER (WHERE l.is_open),0),2)::text AS outstanding,
        round(coalesce(sum(f.period_value),0),2)::text AS fulfilled,
        coalesce(bool_or(f.has_activity),false) AS has_activity,
        count(*) FILTER (WHERE l.subtotal <> round(l.ordered_quantity * l.unit_price,2)
          OR NOT (l.is_open OR l.is_complete)
          OR coalesce(f.quantity,0) > l.ordered_quantity
          OR (l.is_complete AND coalesce(f.quantity,0) <> l.ordered_quantity)
          OR NOT coalesce(f.valid_references,true))::integer AS inconsistent_lines
      FROM lines l LEFT JOIN fulfillment_totals f USING (order_id, product_id)
    )
    SELECT
      round(coalesce((SELECT sum(total_amount) FROM selected_orders WHERE in_period),0),2)::text AS "orderValue",
      fulfilled AS "fulfilledValue", outstanding AS "outstandingValue",
      has_activity OR EXISTS (SELECT 1 FROM selected_orders WHERE in_period) AS "hasActivity",
      inconsistent_lines AS "inconsistentLines"
      ${
        includeTrend
          ? Prisma.sql`, ${trendSeries(Prisma.sql`
          SELECT date_trunc(b.granularity,posted_at AT TIME ZONE b.timezone) AS bucket,
            sum(amount) AS amount
          FROM period_allocations CROSS JOIN bounds b WHERE in_period GROUP BY 1
        `)} AS trend,
        ${trendSeries(Prisma.sql`
          SELECT date_trunc(b.granularity,o.order_date::timestamp) AS bucket,
            sum(o.total_amount) AS amount
          FROM ${orders} o CROSS JOIN bounds b
          WHERE o.organization_id=b.id AND o.status IN (${open},${complete})
            AND o.order_date BETWEEN b.starts_on AND b.ends_on
          GROUP BY 1
        `)} AS "orderTrend"`
          : Prisma.empty
      }
    FROM line_totals
  `;
}

type Aggregate = {
  orderValue: string;
  fulfilledValue: string;
  outstandingValue: string;
  hasActivity: boolean;
  inconsistentLines: number;
  trend?: { date: string; value: string }[];
  orderTrend?: { date: string; value: string }[];
};

type Result = {
  currency: string;
  timezone: string;
  startDate: string;
  endDate: string;
  snapshotAt: Date;
  granularity: "day" | "month";
  purchase?: Aggregate;
  sales?: Aggregate;
};

export async function financialSummary(
  database: PrismaClient,
  organizationId: number,
  { scope, startDate, endDate }: ReturnType<typeof financeFilters>,
  includeTrend = false,
) {
  const purchase = scope !== "sales";
  const sales = scope !== "purchase";

  // PostgreSQL gives this single read-only statement one MVCC snapshot.
  const [result] = await database.$queryRaw<Result[]>`
    WITH calendar AS (
      SELECT o.id, o.currency, o.timezone, statement_timestamp() AS snapshot_at,
        date_trunc('month', statement_timestamp() AT TIME ZONE o.timezone)::date AS month_start
      FROM stockify.organization o WHERE o.id = ${organizationId}::smallint
    ), dates AS (
      SELECT *, coalesce(${startDate}::date, month_start) AS starts_on,
        coalesce(${endDate}::date, (month_start + interval '1 month - 1 day')::date) AS ends_on
      FROM calendar
    ), bounds AS (
      SELECT *, starts_on::timestamp AT TIME ZONE timezone AS starts_at,
        (ends_on + 1)::timestamp AT TIME ZONE timezone AS ends_at,
        CASE WHEN ends_on - starts_on < 92 THEN 'day' ELSE 'month' END AS granularity
      FROM dates
    )
    SELECT b.currency, b.timezone, b.granularity, b.snapshot_at AS "snapshotAt",
      to_char(b.starts_on,'YYYY-MM-DD') AS "startDate", to_char(b.ends_on,'YYYY-MM-DD') AS "endDate"
      ${purchase ? Prisma.sql`, to_jsonb(p) AS purchase` : Prisma.empty}
      ${sales ? Prisma.sql`, to_jsonb(s) AS sales` : Prisma.empty}
    FROM bounds b
      ${purchase ? Prisma.sql`CROSS JOIN LATERAL (${aggregate("purchase", includeTrend)}) p` : Prisma.empty}
      ${sales ? Prisma.sql`CROSS JOIN LATERAL (${aggregate("sales", includeTrend)}) s` : Prisma.empty}
  `;
  if (!result) throw new AuthError(404, "Organisasi tidak ditemukan.");
  const { purchase: purchases, sales: salesTotals } = result;
  if (purchases?.inconsistentLines || salesTotals?.inconsistentLines) {
    const evidence = [
      purchases?.inconsistentLines
        ? "Pembelian " + purchases.inconsistentLines + " baris"
        : null,
      salesTotals?.inconsistentLines
        ? "Penjualan " + salesTotals.inconsistentLines + " baris"
        : null,
    ]
      .filter(Boolean)
      .join(", ");
    throw new AuthError(
      409,
      "Riwayat transaksi perlu diperiksa. " + evidence + ".",
    );
  }
  return {
    currency: result.currency,
    timezone: result.timezone,
    scope,
    period: { startDate: result.startDate, endDate: result.endDate },
    snapshotAt: result.snapshotAt.toISOString(),
    ...(includeTrend && {
      trend: {
        granularity: result.granularity,
        ...(purchases && { purchase: purchases.trend }),
        ...(salesTotals && { sales: salesTotals.trend }),
        ...(purchases && { purchaseOrders: purchases.orderTrend }),
        ...(salesTotals && { salesOrders: salesTotals.orderTrend }),
      },
    }),
    ...(purchases && {
      purchase: {
        orderValue: purchases.orderValue,
        receivedValue: purchases.fulfilledValue,
        outstandingValue: purchases.outstandingValue,
        hasActivity: purchases.hasActivity,
      },
    }),
    ...(salesTotals && {
      sales: {
        orderValue: salesTotals.orderValue,
        issuedValue: salesTotals.fulfilledValue,
        outstandingValue: salesTotals.outstandingValue,
        hasActivity: salesTotals.hasActivity,
      },
    }),
  };
}
