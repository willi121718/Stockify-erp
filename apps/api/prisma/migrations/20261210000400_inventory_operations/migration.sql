BEGIN;
SET LOCAL search_path = stockify, pg_catalog;

-- CreateEnum
CREATE TYPE "inventory_document_status" AS ENUM ('DRAFT', 'POSTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "adjustment_type" AS ENUM ('OPENING_STOCK', 'STOCK_ADJUSTMENT');

-- CreateTable
CREATE TABLE "stock_adjustment" (
    "id" UUID NOT NULL,
    "organization_id" SMALLINT NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "operation_type" "adjustment_type" NOT NULL,
    "status" "inventory_document_status" NOT NULL DEFAULT 'DRAFT',
    "reason" VARCHAR(240) NOT NULL,
    "notes" VARCHAR(500),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID NOT NULL,
    "posted_by" UUID,
    "cancelled_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "posted_at" TIMESTAMPTZ(3),
    "cancelled_at" TIMESTAMPTZ(3),

    CONSTRAINT "stock_adjustment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_adjustment_item" (
    "organization_id" SMALLINT NOT NULL,
    "adjustment_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "counted_quantity" DECIMAL(18,3) NOT NULL,
    "expected_quantity" DECIMAL(18,3) NOT NULL,
    "expected_sequence" INTEGER NOT NULL,

    CONSTRAINT "stock_adjustment_item_pkey" PRIMARY KEY ("organization_id","adjustment_id","product_id")
);

-- CreateTable
CREATE TABLE "stock_transfer" (
    "id" UUID NOT NULL,
    "organization_id" SMALLINT NOT NULL,
    "source_warehouse_id" UUID NOT NULL,
    "destination_warehouse_id" UUID NOT NULL,
    "status" "inventory_document_status" NOT NULL DEFAULT 'DRAFT',
    "notes" VARCHAR(500),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID NOT NULL,
    "posted_by" UUID,
    "cancelled_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "posted_at" TIMESTAMPTZ(3),
    "cancelled_at" TIMESTAMPTZ(3),

    CONSTRAINT "stock_transfer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_transfer_item" (
    "organization_id" SMALLINT NOT NULL,
    "transfer_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "quantity" DECIMAL(18,3) NOT NULL,

    CONSTRAINT "stock_transfer_item_pkey" PRIMARY KEY ("organization_id","transfer_id","product_id")
);

-- CreateIndex
CREATE INDEX "stock_adjustment_organization_id_operation_type_status_crea_idx" ON "stock_adjustment"("organization_id", "operation_type", "status", "created_at", "id");

-- CreateIndex
CREATE INDEX "stock_adjustment_organization_id_warehouse_id_created_at_idx" ON "stock_adjustment"("organization_id", "warehouse_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "stock_adjustment_organization_id_id_key" ON "stock_adjustment"("organization_id", "id");

-- CreateIndex
CREATE INDEX "stock_transfer_organization_id_status_created_at_id_idx" ON "stock_transfer"("organization_id", "status", "created_at", "id");

-- CreateIndex
CREATE INDEX "stock_transfer_organization_id_source_warehouse_id_created__idx" ON "stock_transfer"("organization_id", "source_warehouse_id", "created_at");

-- CreateIndex
CREATE INDEX "stock_transfer_organization_id_destination_warehouse_id_cre_idx" ON "stock_transfer"("organization_id", "destination_warehouse_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfer_organization_id_id_key" ON "stock_transfer"("organization_id", "id");

-- CreateIndex
CREATE INDEX "stock_movement_organization_id_reference_type_reference_id_idx" ON "stock_movement"("organization_id", "reference_type", "reference_id");

-- AddForeignKey
ALTER TABLE "stock_adjustment" ADD CONSTRAINT "stock_adjustment_organization_id_warehouse_id_fkey" FOREIGN KEY ("organization_id", "warehouse_id") REFERENCES "warehouse"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stock_adjustment" ADD CONSTRAINT "stock_adjustment_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "user"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stock_adjustment" ADD CONSTRAINT "stock_adjustment_organization_id_posted_by_fkey" FOREIGN KEY ("organization_id", "posted_by") REFERENCES "user"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stock_adjustment" ADD CONSTRAINT "stock_adjustment_organization_id_cancelled_by_fkey" FOREIGN KEY ("organization_id", "cancelled_by") REFERENCES "user"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stock_adjustment_item" ADD CONSTRAINT "stock_adjustment_item_organization_id_adjustment_id_fkey" FOREIGN KEY ("organization_id", "adjustment_id") REFERENCES "stock_adjustment"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stock_adjustment_item" ADD CONSTRAINT "stock_adjustment_item_organization_id_product_id_fkey" FOREIGN KEY ("organization_id", "product_id") REFERENCES "product"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stock_transfer" ADD CONSTRAINT "stock_transfer_organization_id_source_warehouse_id_fkey" FOREIGN KEY ("organization_id", "source_warehouse_id") REFERENCES "warehouse"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stock_transfer" ADD CONSTRAINT "stock_transfer_organization_id_destination_warehouse_id_fkey" FOREIGN KEY ("organization_id", "destination_warehouse_id") REFERENCES "warehouse"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stock_transfer" ADD CONSTRAINT "stock_transfer_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "user"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stock_transfer" ADD CONSTRAINT "stock_transfer_organization_id_posted_by_fkey" FOREIGN KEY ("organization_id", "posted_by") REFERENCES "user"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stock_transfer" ADD CONSTRAINT "stock_transfer_organization_id_cancelled_by_fkey" FOREIGN KEY ("organization_id", "cancelled_by") REFERENCES "user"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stock_transfer_item" ADD CONSTRAINT "stock_transfer_item_organization_id_transfer_id_fkey" FOREIGN KEY ("organization_id", "transfer_id") REFERENCES "stock_transfer"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stock_transfer_item" ADD CONSTRAINT "stock_transfer_item_organization_id_product_id_fkey" FOREIGN KEY ("organization_id", "product_id") REFERENCES "product"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE stockify.stock_adjustment
  ADD CONSTRAINT stock_adjustment_reason_present CHECK (btrim(reason) <> ''),
  ADD CONSTRAINT stock_adjustment_version_positive CHECK (version > 0),
  ADD CONSTRAINT stock_adjustment_status_metadata CHECK (
    (status = 'DRAFT' AND posted_at IS NULL AND posted_by IS NULL AND cancelled_at IS NULL AND cancelled_by IS NULL)
    OR (status = 'POSTED' AND posted_at IS NOT NULL AND posted_by IS NOT NULL AND cancelled_at IS NULL AND cancelled_by IS NULL)
    OR (status = 'CANCELLED' AND cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL AND posted_at IS NULL AND posted_by IS NULL)
  );

ALTER TABLE stockify.stock_transfer
  ADD CONSTRAINT stock_transfer_distinct_warehouses CHECK (source_warehouse_id <> destination_warehouse_id),
  ADD CONSTRAINT stock_transfer_version_positive CHECK (version > 0),
  ADD CONSTRAINT stock_transfer_status_metadata CHECK (
    (status = 'DRAFT' AND posted_at IS NULL AND posted_by IS NULL AND cancelled_at IS NULL AND cancelled_by IS NULL)
    OR (status = 'POSTED' AND posted_at IS NOT NULL AND posted_by IS NOT NULL AND cancelled_at IS NULL AND cancelled_by IS NULL)
    OR (status = 'CANCELLED' AND cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL AND posted_at IS NULL AND posted_by IS NULL)
  );

ALTER TABLE stockify.stock_adjustment_item
  ADD CONSTRAINT stock_adjustment_item_count_valid CHECK (counted_quantity >= 0 AND counted_quantity <> 'NaN'::numeric),
  ADD CONSTRAINT stock_adjustment_item_snapshot_valid CHECK (
    expected_quantity >= 0 AND expected_quantity <> 'NaN'::numeric
    AND expected_sequence >= 0 AND (expected_sequence > 0 OR expected_quantity = 0)
  );

ALTER TABLE stockify.stock_transfer_item
  ADD CONSTRAINT stock_transfer_item_quantity_positive CHECK (quantity > 0 AND quantity <> 'NaN'::numeric);

CREATE FUNCTION stockify.guard_stock_document() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, stockify
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'DRAFT' OR NEW.version <> 1 THEN
      RAISE EXCEPTION 'invalid initial stock document state' USING ERRCODE = '23514';
    END IF;
  ELSE
    IF OLD.status <> 'DRAFT' THEN
      RAISE EXCEPTION 'closed stock document' USING ERRCODE = '55000';
    END IF;
    IF NEW.version <> OLD.version + 1 THEN
      RAISE EXCEPTION 'invalid stock document version' USING ERRCODE = '23514';
    END IF;
    IF NEW.status <> 'DRAFT' AND
      to_jsonb(NEW) - ARRAY['status','version','updated_at','posted_at','posted_by','cancelled_at','cancelled_by']
      <> to_jsonb(OLD) - ARRAY['status','version','updated_at','posted_at','posted_by','cancelled_at','cancelled_by']
    THEN
      RAISE EXCEPTION 'stock document data changed during close' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION stockify.guard_stock_document_line() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, stockify
AS $function$
DECLARE
  lifecycle stockify.inventory_document_status;
  adjustment_kind stockify.adjustment_type;
BEGIN
  IF TG_TABLE_NAME = 'stock_adjustment_item' THEN
    SELECT status, operation_type INTO lifecycle, adjustment_kind
    FROM stockify.stock_adjustment
    WHERE organization_id = COALESCE(NEW.organization_id, OLD.organization_id)
      AND id = COALESCE(NEW.adjustment_id, OLD.adjustment_id)
    FOR SHARE;
    IF TG_OP = 'INSERT' AND adjustment_kind = 'OPENING_STOCK' AND
        (NEW.counted_quantity <= 0 OR NEW.expected_quantity <> 0 OR NEW.expected_sequence <> 0) THEN
      RAISE EXCEPTION 'invalid opening stock line' USING ERRCODE = '23514';
    END IF;
  ELSE
    SELECT status INTO lifecycle
    FROM stockify.stock_transfer
    WHERE organization_id = COALESCE(NEW.organization_id, OLD.organization_id)
      AND id = COALESCE(NEW.transfer_id, OLD.transfer_id)
    FOR SHARE;
  END IF;
  IF lifecycle IS DISTINCT FROM 'DRAFT' THEN
    RAISE EXCEPTION 'closed stock document line' USING ERRCODE = '55000';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION stockify.guard_document_movement_reference() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, stockify
AS $function$
BEGIN
  IF NEW.reference_type NOT IN ('OPENING_STOCK', 'STOCK_ADJUSTMENT', 'STOCK_TRANSFER')
      OR NEW.reference_type IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.reference_line IS DISTINCT FROM NEW.product_id::text
      OR NEW.operation_id <> concat(NEW.reference_type, ':', NEW.reference_id, ':', NEW.reference_line, ':',
          CASE WHEN NEW.quantity_delta > 0 THEN 'IN' ELSE 'OUT' END) THEN
    RAISE EXCEPTION 'invalid stock document movement identity' USING ERRCODE = '23514';
  END IF;
  IF NEW.reference_type = 'STOCK_TRANSFER' THEN
    IF NOT EXISTS (
      SELECT 1 FROM stockify.stock_transfer_item i JOIN stockify.stock_transfer d
        ON (i.organization_id, i.transfer_id) = (d.organization_id, d.id)
      WHERE i.organization_id = NEW.organization_id AND i.transfer_id = NEW.reference_id::uuid
        AND i.product_id = NEW.product_id AND d.status = 'DRAFT'
        AND i.quantity = abs(NEW.quantity_delta)
        AND (CASE WHEN NEW.quantity_delta > 0 THEN d.destination_warehouse_id ELSE d.source_warehouse_id END) = NEW.warehouse_id
    ) THEN RAISE EXCEPTION 'invalid transfer movement reference' USING ERRCODE = '23514'; END IF;
  ELSE
    IF NOT EXISTS (
      SELECT 1 FROM stockify.stock_adjustment_item i JOIN stockify.stock_adjustment d
        ON (i.organization_id, i.adjustment_id) = (d.organization_id, d.id)
      WHERE i.organization_id = NEW.organization_id AND i.adjustment_id = NEW.reference_id::uuid
        AND i.product_id = NEW.product_id AND d.warehouse_id = NEW.warehouse_id
        AND d.operation_type::text = NEW.reference_type AND d.status = 'DRAFT'
        AND i.expected_quantity = NEW.quantity_before AND i.counted_quantity = NEW.quantity_after
        AND i.expected_sequence + 1 = NEW.posting_sequence
    ) THEN RAISE EXCEPTION 'invalid adjustment movement reference' USING ERRCODE = '23514'; END IF;
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION stockify.guard_stock_document(), stockify.guard_stock_document_line(),
  stockify.guard_document_movement_reference() FROM PUBLIC, anon, authenticated, stockify_runtime;

CREATE TRIGGER stock_adjustment_runtime_state BEFORE INSERT OR UPDATE ON stockify.stock_adjustment
  FOR EACH ROW WHEN (CURRENT_USER = 'stockify_runtime') EXECUTE FUNCTION stockify.guard_stock_document();
CREATE TRIGGER stock_transfer_runtime_state BEFORE INSERT OR UPDATE ON stockify.stock_transfer
  FOR EACH ROW WHEN (CURRENT_USER = 'stockify_runtime') EXECUTE FUNCTION stockify.guard_stock_document();
CREATE TRIGGER stock_adjustment_item_runtime_state BEFORE INSERT OR DELETE ON stockify.stock_adjustment_item
  FOR EACH ROW WHEN (CURRENT_USER = 'stockify_runtime') EXECUTE FUNCTION stockify.guard_stock_document_line();
CREATE TRIGGER stock_transfer_item_runtime_state BEFORE INSERT OR DELETE ON stockify.stock_transfer_item
  FOR EACH ROW WHEN (CURRENT_USER = 'stockify_runtime') EXECUTE FUNCTION stockify.guard_stock_document_line();
CREATE TRIGGER stock_movement_document_reference BEFORE INSERT ON stockify.stock_movement
  FOR EACH ROW EXECUTE FUNCTION stockify.guard_document_movement_reference();

REVOKE ALL ON TYPE stockify.inventory_document_status, stockify.adjustment_type
  FROM PUBLIC, anon, authenticated, stockify_runtime;
GRANT USAGE ON TYPE stockify.inventory_document_status, stockify.adjustment_type TO stockify_runtime;

REVOKE ALL ON TABLE stockify.stock_adjustment FROM PUBLIC, anon, authenticated, stockify_runtime;
ALTER TABLE stockify.stock_adjustment ENABLE ROW LEVEL SECURITY;
CREATE POLICY stock_adjustment_runtime_select ON stockify.stock_adjustment FOR SELECT TO stockify_runtime USING (organization_id = 1);
CREATE POLICY stock_adjustment_runtime_insert ON stockify.stock_adjustment FOR INSERT TO stockify_runtime WITH CHECK (organization_id = 1);
CREATE POLICY stock_adjustment_runtime_update ON stockify.stock_adjustment FOR UPDATE TO stockify_runtime USING (organization_id = 1) WITH CHECK (organization_id = 1);
GRANT SELECT, INSERT ON TABLE stockify.stock_adjustment TO stockify_runtime;
GRANT UPDATE (warehouse_id,reason,notes,status,version,posted_by,cancelled_by,posted_at,cancelled_at,updated_at) ON TABLE stockify.stock_adjustment TO stockify_runtime;

REVOKE ALL ON TABLE stockify.stock_transfer FROM PUBLIC, anon, authenticated, stockify_runtime;
ALTER TABLE stockify.stock_transfer ENABLE ROW LEVEL SECURITY;
CREATE POLICY stock_transfer_runtime_select ON stockify.stock_transfer FOR SELECT TO stockify_runtime USING (organization_id = 1);
CREATE POLICY stock_transfer_runtime_insert ON stockify.stock_transfer FOR INSERT TO stockify_runtime WITH CHECK (organization_id = 1);
CREATE POLICY stock_transfer_runtime_update ON stockify.stock_transfer FOR UPDATE TO stockify_runtime USING (organization_id = 1) WITH CHECK (organization_id = 1);
GRANT SELECT, INSERT ON TABLE stockify.stock_transfer TO stockify_runtime;
GRANT UPDATE (source_warehouse_id,destination_warehouse_id,notes,status,version,posted_by,cancelled_by,posted_at,cancelled_at,updated_at) ON TABLE stockify.stock_transfer TO stockify_runtime;

REVOKE ALL ON TABLE stockify.stock_adjustment_item FROM PUBLIC, anon, authenticated, stockify_runtime;
ALTER TABLE stockify.stock_adjustment_item ENABLE ROW LEVEL SECURITY;
CREATE POLICY stock_adjustment_item_runtime_select ON stockify.stock_adjustment_item FOR SELECT TO stockify_runtime USING (organization_id = 1);
CREATE POLICY stock_adjustment_item_runtime_insert ON stockify.stock_adjustment_item FOR INSERT TO stockify_runtime WITH CHECK (organization_id = 1);
CREATE POLICY stock_adjustment_item_runtime_delete ON stockify.stock_adjustment_item FOR DELETE TO stockify_runtime USING (organization_id = 1);
GRANT SELECT, INSERT, DELETE ON TABLE stockify.stock_adjustment_item TO stockify_runtime;

REVOKE ALL ON TABLE stockify.stock_transfer_item FROM PUBLIC, anon, authenticated, stockify_runtime;
ALTER TABLE stockify.stock_transfer_item ENABLE ROW LEVEL SECURITY;
CREATE POLICY stock_transfer_item_runtime_select ON stockify.stock_transfer_item FOR SELECT TO stockify_runtime USING (organization_id = 1);
CREATE POLICY stock_transfer_item_runtime_insert ON stockify.stock_transfer_item FOR INSERT TO stockify_runtime WITH CHECK (organization_id = 1);
CREATE POLICY stock_transfer_item_runtime_delete ON stockify.stock_transfer_item FOR DELETE TO stockify_runtime USING (organization_id = 1);
GRANT SELECT, INSERT, DELETE ON TABLE stockify.stock_transfer_item TO stockify_runtime;

COMMIT;
