BEGIN;
SET LOCAL search_path = stockify, pg_catalog;

-- CreateEnum
CREATE TYPE "purchase_order_status" AS ENUM ('DRAFT', 'CONFIRMED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED');

-- CreateTable
CREATE TABLE "purchase_order" (
    "id" UUID NOT NULL,
    "organization_id" SMALLINT NOT NULL,
    "supplier_id" UUID NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "status" "purchase_order_status" NOT NULL DEFAULT 'DRAFT',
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

    CONSTRAINT "purchase_order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_order_item" (
    "organization_id" SMALLINT NOT NULL,
    "purchase_order_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "unit_code" VARCHAR(40) NOT NULL,
    "unit_name" VARCHAR(120) NOT NULL,
    "ordered_quantity" DECIMAL(18,3) NOT NULL,
    "unit_price" DECIMAL(18,2) NOT NULL,
    "subtotal" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "purchase_order_item_pkey" PRIMARY KEY ("organization_id","purchase_order_id","product_id")
);

-- CreateTable
CREATE TABLE "goods_receipt" (
    "id" UUID NOT NULL,
    "organization_id" SMALLINT NOT NULL,
    "purchase_order_id" UUID NOT NULL,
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

    CONSTRAINT "goods_receipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goods_receipt_item" (
    "organization_id" SMALLINT NOT NULL,
    "receipt_id" UUID NOT NULL,
    "purchase_order_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "received_quantity" DECIMAL(18,3) NOT NULL,

    CONSTRAINT "goods_receipt_item_pkey" PRIMARY KEY ("organization_id","receipt_id","product_id")
);

-- CreateIndex
CREATE INDEX "purchase_order_organization_id_status_order_date_id_idx" ON "purchase_order"("organization_id", "status", "order_date", "id");

-- CreateIndex
CREATE INDEX "purchase_order_organization_id_supplier_id_order_date_idx" ON "purchase_order"("organization_id", "supplier_id", "order_date");

-- CreateIndex
CREATE INDEX "purchase_order_organization_id_warehouse_id_order_date_idx" ON "purchase_order"("organization_id", "warehouse_id", "order_date");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_order_organization_id_id_key" ON "purchase_order"("organization_id", "id");

-- CreateIndex
CREATE INDEX "goods_receipt_organization_id_purchase_order_id_status_idx" ON "goods_receipt"("organization_id", "purchase_order_id", "status");

-- CreateIndex
CREATE INDEX "goods_receipt_organization_id_status_created_at_id_idx" ON "goods_receipt"("organization_id", "status", "created_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "goods_receipt_organization_id_id_purchase_order_id_key" ON "goods_receipt"("organization_id", "id", "purchase_order_id");

-- CreateIndex
CREATE INDEX "goods_receipt_item_organization_id_purchase_order_id_produc_idx" ON "goods_receipt_item"("organization_id", "purchase_order_id", "product_id");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_organization_id_id_key" ON "supplier"("organization_id", "id");

-- AddForeignKey
ALTER TABLE "purchase_order" ADD CONSTRAINT "purchase_order_organization_id_supplier_id_fkey" FOREIGN KEY ("organization_id", "supplier_id") REFERENCES "supplier"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "purchase_order" ADD CONSTRAINT "purchase_order_organization_id_warehouse_id_fkey" FOREIGN KEY ("organization_id", "warehouse_id") REFERENCES "warehouse"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "purchase_order" ADD CONSTRAINT "purchase_order_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "user"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "purchase_order" ADD CONSTRAINT "purchase_order_organization_id_confirmed_by_fkey" FOREIGN KEY ("organization_id", "confirmed_by") REFERENCES "user"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "purchase_order" ADD CONSTRAINT "purchase_order_organization_id_cancelled_by_fkey" FOREIGN KEY ("organization_id", "cancelled_by") REFERENCES "user"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "purchase_order_item" ADD CONSTRAINT "purchase_order_item_organization_id_purchase_order_id_fkey" FOREIGN KEY ("organization_id", "purchase_order_id") REFERENCES "purchase_order"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "purchase_order_item" ADD CONSTRAINT "purchase_order_item_organization_id_product_id_fkey" FOREIGN KEY ("organization_id", "product_id") REFERENCES "product"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "purchase_order_item" ADD CONSTRAINT "purchase_order_item_organization_id_unit_id_fkey" FOREIGN KEY ("organization_id", "unit_id") REFERENCES "unit"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "goods_receipt" ADD CONSTRAINT "goods_receipt_organization_id_purchase_order_id_fkey" FOREIGN KEY ("organization_id", "purchase_order_id") REFERENCES "purchase_order"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "goods_receipt" ADD CONSTRAINT "goods_receipt_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "user"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "goods_receipt" ADD CONSTRAINT "goods_receipt_organization_id_posted_by_fkey" FOREIGN KEY ("organization_id", "posted_by") REFERENCES "user"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "goods_receipt" ADD CONSTRAINT "goods_receipt_organization_id_cancelled_by_fkey" FOREIGN KEY ("organization_id", "cancelled_by") REFERENCES "user"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "goods_receipt_item" ADD CONSTRAINT "goods_receipt_item_organization_id_receipt_id_purchase_ord_fkey" FOREIGN KEY ("organization_id", "receipt_id", "purchase_order_id") REFERENCES "goods_receipt"("organization_id", "id", "purchase_order_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "goods_receipt_item" ADD CONSTRAINT "goods_receipt_item_organization_id_purchase_order_id_produ_fkey" FOREIGN KEY ("organization_id", "purchase_order_id", "product_id") REFERENCES "purchase_order_item"("organization_id", "purchase_order_id", "product_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE stockify.purchase_order
  ADD CONSTRAINT purchase_order_valid_total CHECK (total_amount >= 0 AND total_amount <> 'NaN'::numeric),
  ADD CONSTRAINT purchase_order_valid_delivery_date CHECK (expected_delivery_date IS NULL OR expected_delivery_date >= order_date),
  ADD CONSTRAINT purchase_order_lifecycle CHECK (
    version > 0 AND (confirmed_by IS NULL) = (confirmed_at IS NULL)
    AND (cancelled_by IS NULL) = (cancelled_at IS NULL)
    AND (status = 'CANCELLED') = (cancelled_at IS NOT NULL)
    AND (status <> 'DRAFT' OR confirmed_at IS NULL)
    AND (status IN ('DRAFT','CANCELLED') OR confirmed_at IS NOT NULL)
  );

ALTER TABLE stockify.purchase_order_item
  ADD CONSTRAINT purchase_order_item_valid_quantity CHECK (ordered_quantity > 0 AND ordered_quantity <> 'NaN'::numeric),
  ADD CONSTRAINT purchase_order_item_valid_money CHECK (
    unit_price >= 0 AND unit_price <> 'NaN'::numeric AND subtotal >= 0 AND subtotal <> 'NaN'::numeric
    AND subtotal = round(ordered_quantity * unit_price, 2)
  );

ALTER TABLE stockify.goods_receipt
  ADD CONSTRAINT goods_receipt_lifecycle CHECK (
    version > 0 AND (posted_by IS NULL) = (posted_at IS NULL)
    AND (cancelled_by IS NULL) = (cancelled_at IS NULL)
    AND (status = 'POSTED') = (posted_at IS NOT NULL)
    AND (status = 'CANCELLED') = (cancelled_at IS NOT NULL)
  );

ALTER TABLE stockify.goods_receipt_item
  ADD CONSTRAINT goods_receipt_item_valid_quantity CHECK (received_quantity > 0 AND received_quantity <> 'NaN'::numeric);

CREATE FUNCTION stockify.guard_purchase_order() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, stockify
AS $function$
DECLARE
  any_received boolean;
  all_received boolean;
  within_order boolean;
  calculated_total numeric;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'DRAFT' AND NEW.version = 1 THEN RETURN NEW; END IF;
    RAISE EXCEPTION 'invalid initial purchase order state' USING ERRCODE = '23514';
  END IF;
  IF NEW.version <> OLD.version + 1
     OR NOT (CASE OLD.status
       WHEN 'DRAFT' THEN NEW.status IN ('DRAFT','CONFIRMED','CANCELLED')
       WHEN 'CONFIRMED' THEN NEW.status IN ('PARTIALLY_RECEIVED','RECEIVED','CANCELLED')
       WHEN 'PARTIALLY_RECEIVED' THEN NEW.status IN ('PARTIALLY_RECEIVED','RECEIVED')
       ELSE false END)
  THEN RAISE EXCEPTION 'invalid purchase order transition' USING ERRCODE = '55000'; END IF;

  IF NEW.status <> 'DRAFT' AND
    ROW(NEW.supplier_id, NEW.warehouse_id, NEW.order_date, NEW.expected_delivery_date, NEW.notes, NEW.total_amount)
    IS DISTINCT FROM
    ROW(OLD.supplier_id, OLD.warehouse_id, OLD.order_date, OLD.expected_delivery_date, OLD.notes, OLD.total_amount)
  THEN RAISE EXCEPTION 'sealed purchase order terms' USING ERRCODE = '55000'; END IF;
  IF NEW.status <> 'CONFIRMED' AND ROW(NEW.confirmed_at, NEW.confirmed_by) IS DISTINCT FROM ROW(OLD.confirmed_at, OLD.confirmed_by)
  THEN RAISE EXCEPTION 'sealed purchase order confirmation' USING ERRCODE = '55000'; END IF;

  IF NEW.status = 'CONFIRMED' THEN
    SELECT sum(subtotal) INTO calculated_total FROM stockify.purchase_order_item
      WHERE organization_id = NEW.organization_id AND purchase_order_id = NEW.id;
    IF calculated_total IS DISTINCT FROM NEW.total_amount
    THEN RAISE EXCEPTION 'purchase order total does not match lines' USING ERRCODE = '23514'; END IF;
  ELSIF NEW.status = 'CANCELLED' THEN
    IF EXISTS (SELECT 1 FROM stockify.goods_receipt WHERE organization_id = NEW.organization_id
      AND purchase_order_id = NEW.id AND status = 'POSTED')
    THEN RAISE EXCEPTION 'purchase order has posted receipts' USING ERRCODE = '55000'; END IF;
  ELSIF NEW.status IN ('PARTIALLY_RECEIVED','RECEIVED') THEN
    WITH fulfilled AS (
      SELECT i.product_id, sum(i.received_quantity) AS qty
      FROM stockify.goods_receipt_item i JOIN stockify.goods_receipt r
        ON (r.organization_id,r.id,r.purchase_order_id) = (i.organization_id,i.receipt_id,i.purchase_order_id)
      WHERE r.organization_id = NEW.organization_id AND r.purchase_order_id = NEW.id AND r.status = 'POSTED'
      GROUP BY i.product_id
    )
    SELECT bool_or(coalesce(f.qty,0) > 0), bool_and(coalesce(f.qty,0) = i.ordered_quantity),
        bool_and(coalesce(f.qty,0) <= i.ordered_quantity)
    INTO any_received, all_received, within_order
    FROM stockify.purchase_order_item i LEFT JOIN fulfilled f ON f.product_id=i.product_id
    WHERE i.organization_id = NEW.organization_id AND i.purchase_order_id = NEW.id;
    IF any_received IS DISTINCT FROM true OR within_order IS DISTINCT FROM true
      OR all_received IS DISTINCT FROM (NEW.status = 'RECEIVED')
    THEN RAISE EXCEPTION 'purchase fulfillment mismatch' USING ERRCODE = '23514'; END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION stockify.guard_goods_receipt() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, stockify
AS $function$
DECLARE
  lifecycle stockify.purchase_order_status;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'DRAFT' OR NEW.version <> 1
    THEN RAISE EXCEPTION 'invalid initial receipt state' USING ERRCODE = '23514'; END IF;
  ELSE
    IF OLD.status <> 'DRAFT' OR NEW.version <> OLD.version + 1
    THEN RAISE EXCEPTION 'closed or stale receipt' USING ERRCODE = '55000'; END IF;
    IF NEW.status <> 'DRAFT' AND ROW(NEW.delivery_ref, NEW.notes) IS DISTINCT FROM ROW(OLD.delivery_ref, OLD.notes)
    THEN RAISE EXCEPTION 'receipt details changed during close' USING ERRCODE = '55000'; END IF;
    IF NEW.status = 'CANCELLED' THEN RETURN NEW; END IF;
  END IF;

  SELECT status INTO lifecycle FROM stockify.purchase_order
    WHERE organization_id=NEW.organization_id AND id=NEW.purchase_order_id FOR SHARE;
  IF lifecycle IS NULL OR lifecycle NOT IN ('CONFIRMED','PARTIALLY_RECEIVED')
  THEN RAISE EXCEPTION 'purchase order is not receivable' USING ERRCODE = '55000'; END IF;

  IF NEW.status = 'POSTED' AND (
    NOT EXISTS (SELECT 1 FROM stockify.goods_receipt_item i
      WHERE (i.organization_id,i.receipt_id)=(NEW.organization_id,NEW.id))
    OR EXISTS (SELECT 1 FROM stockify.goods_receipt_item i
      WHERE (i.organization_id,i.receipt_id)=(NEW.organization_id,NEW.id)
      AND NOT EXISTS (SELECT 1 FROM stockify.stock_movement m
        WHERE m.organization_id=i.organization_id AND m.reference_type='PURCHASE_RECEIPT'
          AND m.reference_id=NEW.id::text AND m.reference_line=i.product_id::text
          AND m.quantity_delta=i.received_quantity AND m.performed_by=NEW.posted_by))
  ) THEN RAISE EXCEPTION 'receipt movements missing' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION stockify.guard_purchasing_line() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, stockify
AS $function$
DECLARE
  lifecycle text;
BEGIN
  IF TG_TABLE_NAME = 'purchase_order_item' THEN
    SELECT status::text INTO lifecycle FROM stockify.purchase_order
      WHERE organization_id=coalesce(NEW.organization_id,OLD.organization_id)
        AND id=coalesce(NEW.purchase_order_id,OLD.purchase_order_id) FOR SHARE;
  ELSE
    SELECT status::text INTO lifecycle FROM stockify.goods_receipt
      WHERE organization_id=coalesce(NEW.organization_id,OLD.organization_id)
        AND id=coalesce(NEW.receipt_id,OLD.receipt_id) FOR SHARE;
  END IF;
  IF lifecycle IS DISTINCT FROM 'DRAFT'
  THEN RAISE EXCEPTION 'sealed purchasing line' USING ERRCODE = '55000'; END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION stockify.guard_purchase_movement() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, stockify
AS $function$
BEGIN
  IF NEW.movement_type <> 'INCREASE' OR NEW.reference_line IS DISTINCT FROM NEW.product_id::text
    OR NEW.operation_id <> concat('PURCHASE_RECEIPT:',NEW.reference_id,':',NEW.reference_line,':IN')
    OR NOT EXISTS (
      SELECT 1 FROM stockify.goods_receipt_item i
      JOIN stockify.goods_receipt r ON (r.organization_id,r.id,r.purchase_order_id)=(i.organization_id,i.receipt_id,i.purchase_order_id)
      JOIN stockify.purchase_order p ON (p.organization_id,p.id)=(r.organization_id,r.purchase_order_id)
      WHERE r.organization_id=NEW.organization_id AND r.id=NEW.reference_id::uuid AND r.status='DRAFT'
        AND p.status IN ('CONFIRMED','PARTIALLY_RECEIVED') AND p.warehouse_id=NEW.warehouse_id
        AND i.product_id=NEW.product_id AND i.received_quantity=NEW.quantity_delta
    )
  THEN RAISE EXCEPTION 'invalid purchase movement reference' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION stockify.guard_purchase_order(), stockify.guard_goods_receipt(),
  stockify.guard_purchasing_line(), stockify.guard_purchase_movement() FROM PUBLIC, anon, authenticated, stockify_runtime;

CREATE TRIGGER purchase_order_runtime_state BEFORE INSERT OR UPDATE ON stockify.purchase_order
  FOR EACH ROW WHEN (CURRENT_USER='stockify_runtime') EXECUTE FUNCTION stockify.guard_purchase_order();
CREATE TRIGGER goods_receipt_runtime_state BEFORE INSERT OR UPDATE ON stockify.goods_receipt
  FOR EACH ROW WHEN (CURRENT_USER='stockify_runtime') EXECUTE FUNCTION stockify.guard_goods_receipt();
CREATE TRIGGER purchase_order_item_runtime_state BEFORE INSERT OR DELETE ON stockify.purchase_order_item
  FOR EACH ROW WHEN (CURRENT_USER='stockify_runtime') EXECUTE FUNCTION stockify.guard_purchasing_line();
CREATE TRIGGER goods_receipt_item_runtime_state BEFORE INSERT OR DELETE ON stockify.goods_receipt_item
  FOR EACH ROW WHEN (CURRENT_USER='stockify_runtime') EXECUTE FUNCTION stockify.guard_purchasing_line();
CREATE TRIGGER stock_movement_purchase_reference BEFORE INSERT ON stockify.stock_movement
  FOR EACH ROW WHEN (NEW.reference_type='PURCHASE_RECEIPT') EXECUTE FUNCTION stockify.guard_purchase_movement();

REVOKE ALL ON TYPE stockify.purchase_order_status FROM PUBLIC, anon, authenticated, stockify_runtime;
GRANT USAGE ON TYPE stockify.purchase_order_status TO stockify_runtime;

REVOKE ALL ON TABLE stockify.purchase_order FROM PUBLIC, anon, authenticated, stockify_runtime;
ALTER TABLE stockify.purchase_order ENABLE ROW LEVEL SECURITY;
CREATE POLICY purchase_order_runtime_select ON stockify.purchase_order FOR SELECT TO stockify_runtime USING (organization_id = 1);
CREATE POLICY purchase_order_runtime_insert ON stockify.purchase_order FOR INSERT TO stockify_runtime WITH CHECK (organization_id = 1);
CREATE POLICY purchase_order_runtime_update ON stockify.purchase_order FOR UPDATE TO stockify_runtime USING (organization_id = 1) WITH CHECK (organization_id = 1);
GRANT SELECT, INSERT ON TABLE stockify.purchase_order TO stockify_runtime;
GRANT UPDATE (supplier_id,warehouse_id,order_date,expected_delivery_date,notes,total_amount,status,version,confirmed_at,confirmed_by,cancelled_at,cancelled_by,updated_at) ON TABLE stockify.purchase_order TO stockify_runtime;

REVOKE ALL ON TABLE stockify.goods_receipt FROM PUBLIC, anon, authenticated, stockify_runtime;
ALTER TABLE stockify.goods_receipt ENABLE ROW LEVEL SECURITY;
CREATE POLICY goods_receipt_runtime_select ON stockify.goods_receipt FOR SELECT TO stockify_runtime USING (organization_id = 1);
CREATE POLICY goods_receipt_runtime_insert ON stockify.goods_receipt FOR INSERT TO stockify_runtime WITH CHECK (organization_id = 1);
CREATE POLICY goods_receipt_runtime_update ON stockify.goods_receipt FOR UPDATE TO stockify_runtime USING (organization_id = 1) WITH CHECK (organization_id = 1);
GRANT SELECT, INSERT ON TABLE stockify.goods_receipt TO stockify_runtime;
GRANT UPDATE (delivery_ref,notes,status,version,posted_at,posted_by,cancelled_at,cancelled_by,updated_at) ON TABLE stockify.goods_receipt TO stockify_runtime;

REVOKE ALL ON TABLE stockify.purchase_order_item FROM PUBLIC, anon, authenticated, stockify_runtime;
ALTER TABLE stockify.purchase_order_item ENABLE ROW LEVEL SECURITY;
CREATE POLICY purchase_order_item_runtime_select ON stockify.purchase_order_item FOR SELECT TO stockify_runtime USING (organization_id = 1);
CREATE POLICY purchase_order_item_runtime_insert ON stockify.purchase_order_item FOR INSERT TO stockify_runtime WITH CHECK (organization_id = 1);
CREATE POLICY purchase_order_item_runtime_delete ON stockify.purchase_order_item FOR DELETE TO stockify_runtime USING (organization_id = 1);
GRANT SELECT, INSERT, DELETE ON TABLE stockify.purchase_order_item TO stockify_runtime;

REVOKE ALL ON TABLE stockify.goods_receipt_item FROM PUBLIC, anon, authenticated, stockify_runtime;
ALTER TABLE stockify.goods_receipt_item ENABLE ROW LEVEL SECURITY;
CREATE POLICY goods_receipt_item_runtime_select ON stockify.goods_receipt_item FOR SELECT TO stockify_runtime USING (organization_id = 1);
CREATE POLICY goods_receipt_item_runtime_insert ON stockify.goods_receipt_item FOR INSERT TO stockify_runtime WITH CHECK (organization_id = 1);
CREATE POLICY goods_receipt_item_runtime_delete ON stockify.goods_receipt_item FOR DELETE TO stockify_runtime USING (organization_id = 1);
GRANT SELECT, INSERT, DELETE ON TABLE stockify.goods_receipt_item TO stockify_runtime;

COMMIT;
