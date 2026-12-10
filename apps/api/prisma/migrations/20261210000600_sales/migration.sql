BEGIN;
SET LOCAL search_path = stockify, pg_catalog;

-- CreateEnum
CREATE TYPE "sales_order_status" AS ENUM ('DRAFT', 'CONFIRMED', 'PARTIALLY_FULFILLED', 'FULFILLED', 'CANCELLED');

-- CreateTable
CREATE TABLE "sales_order" (
    "id" UUID NOT NULL,
    "organization_id" SMALLINT NOT NULL,
    "customer_id" UUID NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "status" "sales_order_status" NOT NULL DEFAULT 'DRAFT',
    "order_date" DATE NOT NULL,
    "expected_delivery_date" DATE,
    "notes" VARCHAR(500),
    "total_amount" DECIMAL(18,2) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID NOT NULL,
    "confirmed_by" UUID,
    "cancelled_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "confirmed_at" TIMESTAMPTZ(3),
    "cancelled_at" TIMESTAMPTZ(3),

    CONSTRAINT "sales_order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sales_order_item" (
    "organization_id" SMALLINT NOT NULL,
    "sales_order_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "unit_code" VARCHAR(40) NOT NULL,
    "unit_name" VARCHAR(120) NOT NULL,
    "ordered_quantity" DECIMAL(18,3) NOT NULL,
    "unit_price" DECIMAL(18,2) NOT NULL,
    "subtotal" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "sales_order_item_pkey" PRIMARY KEY ("organization_id","sales_order_id","product_id")
);

-- CreateTable
CREATE TABLE "goods_issue" (
    "id" UUID NOT NULL,
    "organization_id" SMALLINT NOT NULL,
    "sales_order_id" UUID NOT NULL,
    "status" "inventory_document_status" NOT NULL DEFAULT 'DRAFT',
    "delivery_ref" VARCHAR(120),
    "notes" VARCHAR(500),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID NOT NULL,
    "posted_by" UUID,
    "cancelled_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "posted_at" TIMESTAMPTZ(3),
    "cancelled_at" TIMESTAMPTZ(3),

    CONSTRAINT "goods_issue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goods_issue_item" (
    "organization_id" SMALLINT NOT NULL,
    "issue_id" UUID NOT NULL,
    "sales_order_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "issued_quantity" DECIMAL(18,3) NOT NULL,

    CONSTRAINT "goods_issue_item_pkey" PRIMARY KEY ("organization_id","issue_id","product_id")
);

-- CreateIndex
CREATE INDEX "sales_order_organization_id_status_order_date_id_idx" ON "sales_order"("organization_id", "status", "order_date", "id");

-- CreateIndex
CREATE INDEX "sales_order_organization_id_customer_id_order_date_idx" ON "sales_order"("organization_id", "customer_id", "order_date");

-- CreateIndex
CREATE INDEX "sales_order_organization_id_warehouse_id_order_date_idx" ON "sales_order"("organization_id", "warehouse_id", "order_date");

-- CreateIndex
CREATE UNIQUE INDEX "sales_order_organization_id_id_key" ON "sales_order"("organization_id", "id");

-- CreateIndex
CREATE INDEX "goods_issue_organization_id_sales_order_id_status_idx" ON "goods_issue"("organization_id", "sales_order_id", "status");

-- CreateIndex
CREATE INDEX "goods_issue_organization_id_status_created_at_id_idx" ON "goods_issue"("organization_id", "status", "created_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "goods_issue_organization_id_id_sales_order_id_key" ON "goods_issue"("organization_id", "id", "sales_order_id");

-- CreateIndex
CREATE INDEX "goods_issue_item_organization_id_sales_order_id_product_id_idx" ON "goods_issue_item"("organization_id", "sales_order_id", "product_id");

-- CreateIndex
CREATE UNIQUE INDEX "customer_organization_id_id_key" ON "customer"("organization_id", "id");

-- AddForeignKey
ALTER TABLE "sales_order" ADD CONSTRAINT "sales_order_organization_id_customer_id_fkey" FOREIGN KEY ("organization_id", "customer_id") REFERENCES "customer"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sales_order" ADD CONSTRAINT "sales_order_organization_id_warehouse_id_fkey" FOREIGN KEY ("organization_id", "warehouse_id") REFERENCES "warehouse"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sales_order" ADD CONSTRAINT "sales_order_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "user"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sales_order" ADD CONSTRAINT "sales_order_organization_id_confirmed_by_fkey" FOREIGN KEY ("organization_id", "confirmed_by") REFERENCES "user"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sales_order" ADD CONSTRAINT "sales_order_organization_id_cancelled_by_fkey" FOREIGN KEY ("organization_id", "cancelled_by") REFERENCES "user"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sales_order_item" ADD CONSTRAINT "sales_order_item_organization_id_sales_order_id_fkey" FOREIGN KEY ("organization_id", "sales_order_id") REFERENCES "sales_order"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sales_order_item" ADD CONSTRAINT "sales_order_item_organization_id_product_id_fkey" FOREIGN KEY ("organization_id", "product_id") REFERENCES "product"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sales_order_item" ADD CONSTRAINT "sales_order_item_organization_id_unit_id_fkey" FOREIGN KEY ("organization_id", "unit_id") REFERENCES "unit"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "goods_issue" ADD CONSTRAINT "goods_issue_organization_id_sales_order_id_fkey" FOREIGN KEY ("organization_id", "sales_order_id") REFERENCES "sales_order"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "goods_issue" ADD CONSTRAINT "goods_issue_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "user"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "goods_issue" ADD CONSTRAINT "goods_issue_organization_id_posted_by_fkey" FOREIGN KEY ("organization_id", "posted_by") REFERENCES "user"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "goods_issue" ADD CONSTRAINT "goods_issue_organization_id_cancelled_by_fkey" FOREIGN KEY ("organization_id", "cancelled_by") REFERENCES "user"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "goods_issue_item" ADD CONSTRAINT "goods_issue_item_organization_id_issue_id_sales_order_id_fkey" FOREIGN KEY ("organization_id", "issue_id", "sales_order_id") REFERENCES "goods_issue"("organization_id", "id", "sales_order_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "goods_issue_item" ADD CONSTRAINT "goods_issue_item_organization_id_sales_order_id_product_id_fkey" FOREIGN KEY ("organization_id", "sales_order_id", "product_id") REFERENCES "sales_order_item"("organization_id", "sales_order_id", "product_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE stockify.sales_order
  ADD CONSTRAINT sales_order_valid_total CHECK (total_amount >= 0 AND total_amount <> 'NaN'::numeric),
  ADD CONSTRAINT sales_order_valid_delivery_date CHECK (expected_delivery_date IS NULL OR expected_delivery_date >= order_date),
  ADD CONSTRAINT sales_order_lifecycle CHECK (
    version > 0 AND (confirmed_by IS NULL) = (confirmed_at IS NULL)
    AND (cancelled_by IS NULL) = (cancelled_at IS NULL)
    AND (status = 'CANCELLED') = (cancelled_at IS NOT NULL)
    AND (status <> 'DRAFT' OR confirmed_at IS NULL)
    AND (status IN ('DRAFT','CANCELLED') OR confirmed_at IS NOT NULL)
  );

ALTER TABLE stockify.sales_order_item
  ADD CONSTRAINT sales_order_item_valid_quantity CHECK (ordered_quantity > 0 AND ordered_quantity <> 'NaN'::numeric),
  ADD CONSTRAINT sales_order_item_valid_money CHECK (
    unit_price >= 0 AND unit_price <> 'NaN'::numeric AND subtotal >= 0 AND subtotal <> 'NaN'::numeric
    AND subtotal = round(ordered_quantity * unit_price, 2)
  );

ALTER TABLE stockify.goods_issue
  ADD CONSTRAINT goods_issue_lifecycle CHECK (
    version > 0 AND (posted_by IS NULL) = (posted_at IS NULL)
    AND (cancelled_by IS NULL) = (cancelled_at IS NULL)
    AND (status = 'POSTED') = (posted_at IS NOT NULL)
    AND (status = 'CANCELLED') = (cancelled_at IS NOT NULL)
  );

ALTER TABLE stockify.goods_issue_item
  ADD CONSTRAINT goods_issue_item_valid_quantity CHECK (issued_quantity > 0 AND issued_quantity <> 'NaN'::numeric);

CREATE FUNCTION stockify.derive_sales_fulfillment(smallint, uuid) RETURNS stockify.sales_order_status
LANGUAGE sql STABLE SET search_path = pg_catalog, stockify
AS $function$
  WITH issued AS (
    SELECT i.product_id, sum(i.issued_quantity) AS quantity
    FROM stockify.goods_issue_item i JOIN stockify.goods_issue g
      ON (g.organization_id,g.id,g.sales_order_id)=(i.organization_id,i.issue_id,i.sales_order_id)
    WHERE g.organization_id=$1 AND g.sales_order_id=$2 AND g.status='POSTED'
    GROUP BY i.product_id
  )
  SELECT CASE
    WHEN count(*)=0 OR bool_or(coalesce(x.quantity,0)>o.ordered_quantity) THEN NULL
    WHEN bool_and(coalesce(x.quantity,0)=o.ordered_quantity) THEN 'FULFILLED'::stockify.sales_order_status
    WHEN bool_or(coalesce(x.quantity,0)>0) THEN 'PARTIALLY_FULFILLED'::stockify.sales_order_status
    ELSE 'CONFIRMED'::stockify.sales_order_status
  END
  FROM stockify.sales_order_item o LEFT JOIN issued x ON x.product_id=o.product_id
  WHERE o.organization_id=$1 AND o.sales_order_id=$2;
$function$;

CREATE FUNCTION stockify.guard_sales_order() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, stockify
AS $function$
DECLARE
  calculated_total numeric;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'DRAFT' AND NEW.version = 1 THEN RETURN NEW; END IF;
    RAISE EXCEPTION 'invalid initial sales order state' USING ERRCODE = '23514';
  END IF;
  IF NEW.version <> OLD.version + 1
     OR NOT (CASE OLD.status
       WHEN 'DRAFT' THEN NEW.status IN ('DRAFT','CONFIRMED','CANCELLED')
       WHEN 'CONFIRMED' THEN NEW.status IN ('PARTIALLY_FULFILLED','FULFILLED','CANCELLED')
       WHEN 'PARTIALLY_FULFILLED' THEN NEW.status IN ('PARTIALLY_FULFILLED','FULFILLED')
       ELSE false END)
  THEN RAISE EXCEPTION 'invalid sales order transition' USING ERRCODE = '55000'; END IF;

  IF NEW.status <> 'DRAFT' AND
    ROW(NEW.customer_id, NEW.warehouse_id, NEW.order_date, NEW.expected_delivery_date, NEW.notes, NEW.total_amount)
    IS DISTINCT FROM
    ROW(OLD.customer_id, OLD.warehouse_id, OLD.order_date, OLD.expected_delivery_date, OLD.notes, OLD.total_amount)
  THEN RAISE EXCEPTION 'sealed sales order terms' USING ERRCODE = '55000'; END IF;
  IF NEW.status <> 'CONFIRMED' AND ROW(NEW.confirmed_at, NEW.confirmed_by) IS DISTINCT FROM ROW(OLD.confirmed_at, OLD.confirmed_by)
  THEN RAISE EXCEPTION 'sealed sales order confirmation' USING ERRCODE = '55000'; END IF;

  IF NEW.status = 'CONFIRMED' THEN
    SELECT sum(subtotal) INTO calculated_total FROM stockify.sales_order_item
      WHERE organization_id = NEW.organization_id AND sales_order_id = NEW.id;
    IF calculated_total IS DISTINCT FROM NEW.total_amount
    THEN RAISE EXCEPTION 'sales order total does not match lines' USING ERRCODE = '23514'; END IF;
  ELSIF NEW.status = 'CANCELLED' THEN
    IF EXISTS (SELECT 1 FROM stockify.goods_issue WHERE organization_id = NEW.organization_id
      AND sales_order_id = NEW.id AND status = 'POSTED')
    THEN RAISE EXCEPTION 'sales order has posted issues' USING ERRCODE = '55000'; END IF;
  ELSIF NEW.status IN ('PARTIALLY_FULFILLED','FULFILLED') THEN
    IF NEW.status IS DISTINCT FROM stockify.derive_sales_fulfillment(NEW.organization_id,NEW.id)
    THEN RAISE EXCEPTION 'sales fulfillment mismatch' USING ERRCODE = '23514'; END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION stockify.guard_goods_issue() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, stockify
AS $function$
DECLARE
  lifecycle stockify.sales_order_status;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'DRAFT' OR NEW.version <> 1
    THEN RAISE EXCEPTION 'invalid initial issue state' USING ERRCODE = '23514'; END IF;
  ELSE
    IF OLD.status <> 'DRAFT' OR NEW.version <> OLD.version + 1
    THEN RAISE EXCEPTION 'closed or stale issue' USING ERRCODE = '55000'; END IF;
    IF NEW.status <> 'DRAFT' AND ROW(NEW.delivery_ref, NEW.notes) IS DISTINCT FROM ROW(OLD.delivery_ref, OLD.notes)
    THEN RAISE EXCEPTION 'issue details changed during close' USING ERRCODE = '55000'; END IF;
    IF NEW.status = 'CANCELLED' THEN RETURN NEW; END IF;
  END IF;

  SELECT status INTO lifecycle FROM stockify.sales_order
    WHERE organization_id=NEW.organization_id AND id=NEW.sales_order_id FOR SHARE;
  IF lifecycle IS NULL OR lifecycle NOT IN ('CONFIRMED','PARTIALLY_FULFILLED')
  THEN RAISE EXCEPTION 'sales order is not fulfillable' USING ERRCODE = '55000'; END IF;

  IF NEW.status = 'POSTED' AND (
    NOT EXISTS (SELECT 1 FROM stockify.goods_issue_item i
      WHERE (i.organization_id,i.issue_id)=(NEW.organization_id,NEW.id))
    OR EXISTS (SELECT 1 FROM stockify.goods_issue_item i
      WHERE (i.organization_id,i.issue_id)=(NEW.organization_id,NEW.id)
      AND NOT EXISTS (SELECT 1 FROM stockify.stock_movement m
        WHERE m.organization_id=i.organization_id AND m.reference_type='SALES_ISSUE'
          AND m.reference_id=NEW.id::text AND m.reference_line=i.product_id::text
          AND m.quantity_delta=-i.issued_quantity AND m.performed_by=NEW.posted_by))
  ) THEN RAISE EXCEPTION 'issue movements missing' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION stockify.guard_sales_line() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, stockify
AS $function$
DECLARE
  lifecycle text;
  line_count integer;
BEGIN
  IF TG_TABLE_NAME = 'sales_order_item' THEN
    SELECT status::text INTO lifecycle FROM stockify.sales_order
      WHERE organization_id=coalesce(NEW.organization_id,OLD.organization_id)
        AND id=coalesce(NEW.sales_order_id,OLD.sales_order_id) FOR NO KEY UPDATE;
    IF TG_OP='INSERT' THEN
      SELECT count(*) INTO line_count FROM stockify.sales_order_item
        WHERE (organization_id,sales_order_id)=(NEW.organization_id,NEW.sales_order_id);
    END IF;
  ELSE
    SELECT status::text INTO lifecycle FROM stockify.goods_issue
      WHERE organization_id=coalesce(NEW.organization_id,OLD.organization_id)
        AND id=coalesce(NEW.issue_id,OLD.issue_id) FOR NO KEY UPDATE;
    IF TG_OP='INSERT' THEN
      SELECT count(*) INTO line_count FROM stockify.goods_issue_item
        WHERE (organization_id,issue_id)=(NEW.organization_id,NEW.issue_id);
    END IF;
  END IF;
  IF lifecycle IS DISTINCT FROM 'DRAFT'
  THEN RAISE EXCEPTION 'sealed sales line' USING ERRCODE = '55000'; END IF;
  IF line_count >= 12
  THEN RAISE EXCEPTION 'sales line limit exceeded' USING ERRCODE = '23514'; END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION stockify.guard_sales_movement() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, stockify
AS $function$
BEGIN
  IF NEW.movement_type <> 'DECREASE' OR NEW.reference_line IS DISTINCT FROM NEW.product_id::text
    OR NEW.operation_id <> concat('SALES_ISSUE:',NEW.reference_id,':',NEW.reference_line,':OUT')
    OR NOT EXISTS (
      SELECT 1 FROM stockify.goods_issue_item i
      JOIN stockify.goods_issue r ON (r.organization_id,r.id,r.sales_order_id)=(i.organization_id,i.issue_id,i.sales_order_id)
      JOIN stockify.sales_order p ON (p.organization_id,p.id)=(r.organization_id,r.sales_order_id)
      WHERE r.organization_id=NEW.organization_id AND r.id=NEW.reference_id::uuid AND r.status='DRAFT'
        AND p.status IN ('CONFIRMED','PARTIALLY_FULFILLED') AND p.warehouse_id=NEW.warehouse_id
        AND i.product_id=NEW.product_id AND i.issued_quantity=-NEW.quantity_delta
    )
  THEN RAISE EXCEPTION 'invalid sales movement reference' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION stockify.guard_sales_commit() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, stockify
AS $function$
DECLARE
  order_status stockify.sales_order_status;
BEGIN
  IF TG_TABLE_NAME='stock_movement' THEN
    IF NOT EXISTS (SELECT 1 FROM stockify.goods_issue WHERE organization_id=NEW.organization_id
      AND id=NEW.reference_id::uuid AND status='POSTED' AND posted_by=NEW.performed_by)
    THEN RAISE EXCEPTION 'sales movement requires posted issue' USING ERRCODE = '23514'; END IF;
  ELSE
    SELECT status INTO order_status FROM stockify.sales_order
      WHERE (organization_id,id)=(NEW.organization_id,NEW.sales_order_id);
    IF order_status IS DISTINCT FROM stockify.derive_sales_fulfillment(NEW.organization_id,NEW.sales_order_id)
    THEN RAISE EXCEPTION 'posted issue requires matching order fulfillment' USING ERRCODE = '23514'; END IF;
  END IF;
  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION stockify.guard_sales_commit(), stockify.guard_sales_order(), stockify.guard_goods_issue(),
  stockify.guard_sales_line(), stockify.guard_sales_movement() FROM PUBLIC, anon, authenticated, stockify_runtime;

CREATE TRIGGER sales_order_runtime_state BEFORE INSERT OR UPDATE ON stockify.sales_order
  FOR EACH ROW WHEN (CURRENT_USER='stockify_runtime') EXECUTE FUNCTION stockify.guard_sales_order();
CREATE TRIGGER goods_issue_runtime_state BEFORE INSERT OR UPDATE ON stockify.goods_issue
  FOR EACH ROW WHEN (CURRENT_USER='stockify_runtime') EXECUTE FUNCTION stockify.guard_goods_issue();
CREATE TRIGGER sales_order_item_runtime_state BEFORE INSERT OR DELETE ON stockify.sales_order_item
  FOR EACH ROW WHEN (CURRENT_USER='stockify_runtime') EXECUTE FUNCTION stockify.guard_sales_line();
CREATE TRIGGER goods_issue_item_runtime_state BEFORE INSERT OR DELETE ON stockify.goods_issue_item
  FOR EACH ROW WHEN (CURRENT_USER='stockify_runtime') EXECUTE FUNCTION stockify.guard_sales_line();
CREATE TRIGGER stock_movement_sales_reference BEFORE INSERT ON stockify.stock_movement
  FOR EACH ROW WHEN (NEW.reference_type='SALES_ISSUE') EXECUTE FUNCTION stockify.guard_sales_movement();

REVOKE ALL ON FUNCTION stockify.derive_sales_fulfillment(smallint, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION stockify.derive_sales_fulfillment(smallint, uuid) TO stockify_runtime;

CREATE CONSTRAINT TRIGGER goods_issue_sales_commit AFTER UPDATE ON stockify.goods_issue
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (CURRENT_USER='stockify_runtime' AND NEW.status='POSTED')
  EXECUTE FUNCTION stockify.guard_sales_commit();
CREATE CONSTRAINT TRIGGER stock_movement_sales_commit AFTER INSERT ON stockify.stock_movement
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.reference_type='SALES_ISSUE')
  EXECUTE FUNCTION stockify.guard_sales_commit();

REVOKE ALL ON TYPE stockify.sales_order_status FROM PUBLIC, anon, authenticated, stockify_runtime;
GRANT USAGE ON TYPE stockify.sales_order_status TO stockify_runtime;

REVOKE ALL ON TABLE stockify.sales_order FROM PUBLIC, anon, authenticated, stockify_runtime;
ALTER TABLE stockify.sales_order ENABLE ROW LEVEL SECURITY;
CREATE POLICY sales_order_runtime_select ON stockify.sales_order FOR SELECT TO stockify_runtime USING (organization_id = 1);
CREATE POLICY sales_order_runtime_insert ON stockify.sales_order FOR INSERT TO stockify_runtime WITH CHECK (organization_id = 1);
CREATE POLICY sales_order_runtime_update ON stockify.sales_order FOR UPDATE TO stockify_runtime USING (organization_id = 1) WITH CHECK (organization_id = 1);
GRANT SELECT, INSERT ON TABLE stockify.sales_order TO stockify_runtime;
GRANT UPDATE (customer_id,warehouse_id,order_date,expected_delivery_date,notes,total_amount,status,version,confirmed_at,confirmed_by,cancelled_at,cancelled_by,updated_at) ON TABLE stockify.sales_order TO stockify_runtime;

REVOKE ALL ON TABLE stockify.goods_issue FROM PUBLIC, anon, authenticated, stockify_runtime;
ALTER TABLE stockify.goods_issue ENABLE ROW LEVEL SECURITY;
CREATE POLICY goods_issue_runtime_select ON stockify.goods_issue FOR SELECT TO stockify_runtime USING (organization_id = 1);
CREATE POLICY goods_issue_runtime_insert ON stockify.goods_issue FOR INSERT TO stockify_runtime WITH CHECK (organization_id = 1);
CREATE POLICY goods_issue_runtime_update ON stockify.goods_issue FOR UPDATE TO stockify_runtime USING (organization_id = 1) WITH CHECK (organization_id = 1);
GRANT SELECT, INSERT ON TABLE stockify.goods_issue TO stockify_runtime;
GRANT UPDATE (delivery_ref,notes,status,version,posted_at,posted_by,cancelled_at,cancelled_by,updated_at) ON TABLE stockify.goods_issue TO stockify_runtime;

REVOKE ALL ON TABLE stockify.sales_order_item FROM PUBLIC, anon, authenticated, stockify_runtime;
ALTER TABLE stockify.sales_order_item ENABLE ROW LEVEL SECURITY;
CREATE POLICY sales_order_item_runtime_select ON stockify.sales_order_item FOR SELECT TO stockify_runtime USING (organization_id = 1);
CREATE POLICY sales_order_item_runtime_insert ON stockify.sales_order_item FOR INSERT TO stockify_runtime WITH CHECK (organization_id = 1);
CREATE POLICY sales_order_item_runtime_delete ON stockify.sales_order_item FOR DELETE TO stockify_runtime USING (organization_id = 1);
GRANT SELECT, INSERT, DELETE ON TABLE stockify.sales_order_item TO stockify_runtime;

REVOKE ALL ON TABLE stockify.goods_issue_item FROM PUBLIC, anon, authenticated, stockify_runtime;
ALTER TABLE stockify.goods_issue_item ENABLE ROW LEVEL SECURITY;
CREATE POLICY goods_issue_item_runtime_select ON stockify.goods_issue_item FOR SELECT TO stockify_runtime USING (organization_id = 1);
CREATE POLICY goods_issue_item_runtime_insert ON stockify.goods_issue_item FOR INSERT TO stockify_runtime WITH CHECK (organization_id = 1);
CREATE POLICY goods_issue_item_runtime_delete ON stockify.goods_issue_item FOR DELETE TO stockify_runtime USING (organization_id = 1);
GRANT SELECT, INSERT, DELETE ON TABLE stockify.goods_issue_item TO stockify_runtime;

COMMIT;
