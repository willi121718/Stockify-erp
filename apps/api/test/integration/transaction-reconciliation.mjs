import assert from "node:assert/strict";
import console from "node:console";

export async function reconcile(db, scenario, users) {
  const actors = Object.values(users).map((actor) => actor.id);
  const {
    rows: [summary],
  } = await db.query(
    `
    WITH actual AS (
      SELECT m.*,
        lag(quantity_after,1,0) OVER pair AS prior,
        row_number() OVER pair AS sequence
      FROM stockify.stock_movement m WHERE m.organization_id=1 AND m.warehouse_id=ANY($1::uuid[])
      WINDOW pair AS (PARTITION BY warehouse_id, product_id ORDER BY posting_sequence)
    ), rollup AS (
      SELECT warehouse_id,product_id,count(*) AS n,sum(quantity_delta) AS total,
        bool_and(quantity_before=prior AND posting_sequence=sequence
          AND quantity_before+quantity_delta=quantity_after AND quantity_after>=0) AS consistent
      FROM actual GROUP BY 1,2
    ), balances AS (
      SELECT * FROM stockify.inventory_balance WHERE organization_id=1 AND warehouse_id=ANY($1::uuid[])
    ), posted_receipts AS (
      SELECT d.id,d.purchase_order_id,i.product_id,o.warehouse_id,i.received_quantity,d.posted_by
      FROM stockify.goods_receipt d JOIN stockify.goods_receipt_item i
        ON (i.organization_id,i.receipt_id,i.purchase_order_id)=(d.organization_id,d.id,d.purchase_order_id)
      JOIN stockify.purchase_order o ON (o.organization_id,o.id)=(d.organization_id,d.purchase_order_id)
      WHERE d.organization_id=1 AND d.created_by=ANY($2::uuid[]) AND d.status='POSTED'
    ), posted_issues AS (
      SELECT d.id,d.sales_order_id,i.product_id,o.warehouse_id,i.issued_quantity,d.posted_by
      FROM stockify.goods_issue d JOIN stockify.goods_issue_item i
        ON (i.organization_id,i.issue_id,i.sales_order_id)=(d.organization_id,d.id,d.sales_order_id)
      JOIN stockify.sales_order o ON (o.organization_id,o.id)=(d.organization_id,d.sales_order_id)
      WHERE d.organization_id=1 AND d.created_by=ANY($2::uuid[]) AND d.status='POSTED'
    ), posted_transfers AS (
      SELECT d.id,i.product_id,d.source_warehouse_id,d.destination_warehouse_id,i.quantity,d.posted_by
      FROM stockify.stock_transfer d JOIN stockify.stock_transfer_item i
        ON (i.organization_id,i.transfer_id)=(d.organization_id,d.id)
      WHERE d.organization_id=1 AND d.created_by=ANY($2::uuid[]) AND d.status='POSTED'
    ), posted_adjustments AS (
      SELECT d.id,i.product_id,d.warehouse_id,d.operation_type::text AS operation_type,
        i.counted_quantity-i.expected_quantity AS delta,d.posted_by
      FROM stockify.stock_adjustment d JOIN stockify.stock_adjustment_item i
        ON (i.organization_id,i.adjustment_id)=(d.organization_id,d.id)
      WHERE d.organization_id=1 AND d.created_by=ANY($2::uuid[]) AND d.status='POSTED'
        AND i.counted_quantity<>i.expected_quantity
    ), expected AS (
      SELECT 'PURCHASE_RECEIPT' AS kind,id::text AS reference,product_id::text AS line,warehouse_id,
        received_quantity AS delta,posted_by AS actor FROM posted_receipts
      UNION ALL SELECT 'SALES_ISSUE',id::text,product_id::text,warehouse_id,-issued_quantity,posted_by FROM posted_issues
      UNION ALL SELECT 'STOCK_TRANSFER',id::text,product_id::text,source_warehouse_id,-quantity,posted_by FROM posted_transfers
      UNION ALL SELECT 'STOCK_TRANSFER',id::text,product_id::text,destination_warehouse_id,quantity,posted_by FROM posted_transfers
      UNION ALL SELECT operation_type,id::text,product_id::text,warehouse_id,delta,posted_by FROM posted_adjustments
    ), movements_expected AS (
      SELECT *, CASE WHEN delta>0 THEN 'INCREASE' ELSE 'DECREASE' END AS direction,
        concat(kind,':',reference,':',line,':',CASE WHEN delta>0 THEN 'IN' ELSE 'OUT' END) AS operation
      FROM expected
    ), recorded AS (
      SELECT reference_type::text,reference_id::text,reference_line::text,warehouse_id,quantity_delta,performed_by,
        movement_type::text,operation_id::text FROM actual
    ), movement_diff AS (
      (SELECT * FROM recorded EXCEPT ALL SELECT * FROM movements_expected)
      UNION ALL (SELECT * FROM movements_expected EXCEPT ALL SELECT * FROM recorded)
    ), purchased AS (
      SELECT purchase_order_id,product_id,sum(received_quantity) AS qty FROM posted_receipts GROUP BY 1,2
    ), sold AS (
      SELECT sales_order_id,product_id,sum(issued_quantity) AS qty FROM posted_issues GROUP BY 1,2
    ), order_state AS (
      SELECT o.id,o.status::text AS current_status,
        CASE WHEN bool_and(coalesce(r.qty,0)=i.ordered_quantity) THEN 'RECEIVED'
          WHEN bool_or(coalesce(r.qty,0)>0) THEN 'PARTIALLY_RECEIVED' END AS calculated,
        bool_and(coalesce(r.qty,0)<=i.ordered_quantity) AS within_bounds,
        sum(i.subtotal)=o.total_amount AND bool_and(i.subtotal=round(i.ordered_quantity*i.unit_price,2)) AS correct_total
      FROM stockify.purchase_order o JOIN stockify.purchase_order_item i
        ON (i.organization_id,i.purchase_order_id)=(o.organization_id,o.id)
      LEFT JOIN purchased r ON (r.purchase_order_id,r.product_id)=(o.id,i.product_id)
      WHERE o.organization_id=1 AND o.created_by=ANY($2::uuid[]) GROUP BY o.id
      UNION ALL
      SELECT o.id,o.status::text,
        CASE WHEN bool_and(coalesce(r.qty,0)=i.ordered_quantity) THEN 'FULFILLED'
          WHEN bool_or(coalesce(r.qty,0)>0) THEN 'PARTIALLY_FULFILLED' END,
        bool_and(coalesce(r.qty,0)<=i.ordered_quantity),
        sum(i.subtotal)=o.total_amount AND bool_and(i.subtotal=round(i.ordered_quantity*i.unit_price,2))
      FROM stockify.sales_order o JOIN stockify.sales_order_item i
        ON (i.organization_id,i.sales_order_id)=(o.organization_id,o.id)
      LEFT JOIN sold r ON (r.sales_order_id,r.product_id)=(o.id,i.product_id)
      WHERE o.organization_id=1 AND o.created_by=ANY($2::uuid[]) GROUP BY o.id
    )
    SELECT (SELECT count(*)::integer FROM balances) AS balances,
      (SELECT count(*)::integer FROM actual) AS movements,
      (SELECT count(*)::integer FROM order_state) AS orders,
      (SELECT count(*)::integer FROM posted_receipts) AS receipt_lines,
      (SELECT count(*)::integer FROM posted_issues) AS issue_lines,
      (SELECT count(*)::integer FROM posted_transfers) AS transfer_lines,
      (SELECT count(*)::integer FROM posted_adjustments) AS adjustment_lines,
      (SELECT count(*)::integer FROM balances b FULL JOIN rollup r USING (warehouse_id, product_id)
        WHERE NOT coalesce(consistent AND b.quantity_on_hand=r.total AND b.posting_sequence=r.n,false)) AS bad_balances,
      (SELECT count(*)::integer FROM movement_diff) AS bad_movements,
      (SELECT count(*)::integer FROM order_state
        WHERE NOT within_bounds OR NOT correct_total OR
          current_status IN ('FULFILLED','PARTIALLY_FULFILLED','RECEIVED','PARTIALLY_RECEIVED') IS DISTINCT FROM (calculated IS NOT NULL)
          OR (calculated IS NOT NULL AND current_status<>calculated)) AS bad_fulfillment
  `,
    [scenario.warehouses, actors],
  );
  assert(summary.balances > 0 && summary.movements > 0);
  assert.deepEqual(
    [summary.bad_balances, summary.bad_movements, summary.bad_fulfillment],
    [0, 0, 0],
  );
  if (scenario.mainProduct) {
    const {
      rows: [row],
    } = await db.query(
      `
      SELECT count(*)::integer AS balances,sum(quantity_on_hand)::text AS total,
        (SELECT count(*)::integer FROM stockify.stock_movement WHERE organization_id=1 AND product_id=$1) AS movements
      FROM stockify.inventory_balance WHERE organization_id=1 AND product_id=$1
    `,
      [scenario.mainProduct.id],
    );
    assert.deepEqual(row, { balances: 2, total: "48.000", movements: 7 });
  }
  console.log("PASS rekonsiliasi SQL independen " + JSON.stringify(summary));
}
