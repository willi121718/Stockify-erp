BEGIN;

-- CreateEnum
CREATE TYPE "stockify"."movement_type" AS ENUM ('INCREASE', 'DECREASE');

-- CreateTable
CREATE TABLE "stockify"."warehouse" (
    "id" UUID NOT NULL,
    "organization_id" SMALLINT NOT NULL DEFAULT 1,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "address" VARCHAR(500),
    "description" VARCHAR(500),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "warehouse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stockify"."inventory_balance" (
    "id" UUID NOT NULL,
    "organization_id" SMALLINT NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "quantity_on_hand" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "posting_sequence" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_balance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stockify"."stock_movement" (
    "id" UUID NOT NULL,
    "organization_id" SMALLINT NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "movement_type" "stockify"."movement_type" NOT NULL,
    "quantity_delta" DECIMAL(18,3) NOT NULL,
    "quantity_before" DECIMAL(18,3) NOT NULL,
    "quantity_after" DECIMAL(18,3) NOT NULL,
    "posting_sequence" INTEGER NOT NULL,
    "operation_id" VARCHAR(120) NOT NULL,
    "reference_type" VARCHAR(40),
    "reference_id" VARCHAR(120),
    "reference_line" VARCHAR(80),
    "performed_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_movement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "warehouse_organization_id_id_key" ON "stockify"."warehouse"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "warehouse_organization_id_code_key" ON "stockify"."warehouse"("organization_id", "code");

-- CreateIndex
CREATE INDEX "inventory_balance_organization_id_product_id_idx" ON "stockify"."inventory_balance"("organization_id", "product_id");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_balance_organization_id_warehouse_id_product_id_key" ON "stockify"."inventory_balance"("organization_id", "warehouse_id", "product_id");

-- CreateIndex
CREATE INDEX "stock_movement_organization_id_created_at_id_idx" ON "stockify"."stock_movement"("organization_id", "created_at", "id");

-- CreateIndex
CREATE INDEX "stock_movement_organization_id_product_id_created_at_idx" ON "stockify"."stock_movement"("organization_id", "product_id", "created_at");

-- CreateIndex
CREATE INDEX "stock_movement_organization_id_performed_by_idx" ON "stockify"."stock_movement"("organization_id", "performed_by");

-- CreateIndex
CREATE UNIQUE INDEX "stock_movement_organization_id_operation_id_key" ON "stockify"."stock_movement"("organization_id", "operation_id");

-- CreateIndex
CREATE UNIQUE INDEX "movement_balance_sequence_key" ON "stockify"."stock_movement"("organization_id", "warehouse_id", "product_id", "posting_sequence");

-- CreateIndex
CREATE UNIQUE INDEX "user_organization_id_id_key" ON "stockify"."user"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "product_organization_id_id_key" ON "stockify"."product"("organization_id", "id");

-- AddForeignKey
ALTER TABLE "stockify"."warehouse" ADD CONSTRAINT "warehouse_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "stockify"."organization"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stockify"."inventory_balance" ADD CONSTRAINT "inventory_balance_organization_id_warehouse_id_fkey" FOREIGN KEY ("organization_id", "warehouse_id") REFERENCES "stockify"."warehouse"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stockify"."inventory_balance" ADD CONSTRAINT "inventory_balance_organization_id_product_id_fkey" FOREIGN KEY ("organization_id", "product_id") REFERENCES "stockify"."product"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stockify"."stock_movement" ADD CONSTRAINT "stock_movement_organization_id_warehouse_id_product_id_fkey" FOREIGN KEY ("organization_id", "warehouse_id", "product_id") REFERENCES "stockify"."inventory_balance"("organization_id", "warehouse_id", "product_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stockify"."stock_movement" ADD CONSTRAINT "stock_movement_organization_id_performed_by_fkey" FOREIGN KEY ("organization_id", "performed_by") REFERENCES "stockify"."user"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "stockify"."warehouse"
    ADD CONSTRAINT "warehouse_normalized_code" CHECK ("code" COLLATE "C" ~ '^[A-Z0-9][A-Z0-9._-]{0,39}$'),
    ADD CONSTRAINT "warehouse_name_required" CHECK (btrim("name") <> '');

ALTER TABLE "stockify"."inventory_balance"
    ADD CONSTRAINT "inventory_balance_nonnegative" CHECK ("quantity_on_hand" >= 0 AND "quantity_on_hand" <> 'NaN'::numeric),
    ADD CONSTRAINT "inventory_balance_sequence_valid" CHECK ("posting_sequence" >= 0 AND ("posting_sequence" > 0 OR "quantity_on_hand" = 0));

ALTER TABLE "stockify"."stock_movement"
    ADD CONSTRAINT "movement_quantities_valid" CHECK (
        "quantity_before" >= 0 AND "quantity_after" >= 0 AND
        "quantity_before" <> 'NaN'::numeric AND "quantity_after" <> 'NaN'::numeric AND
        "quantity_delta" <> 'NaN'::numeric AND "quantity_delta" <> 0 AND
        "quantity_after" = "quantity_before" + "quantity_delta"
    ),
    ADD CONSTRAINT "movement_direction_valid" CHECK (
        ("movement_type" = 'INCREASE' AND "quantity_delta" > 0) OR
        ("movement_type" = 'DECREASE' AND "quantity_delta" < 0)
    ),
    ADD CONSTRAINT "movement_sequence_positive" CHECK ("posting_sequence" > 0),
    ADD CONSTRAINT "movement_operation_format" CHECK ("operation_id" COLLATE "C" ~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{0,119}$'),
    ADD CONSTRAINT "movement_reference_complete" CHECK (
        ("reference_type" IS NOT NULL AND "reference_id" IS NOT NULL) OR
        ("reference_type" IS NULL AND "reference_id" IS NULL AND "reference_line" IS NULL)
    );

REVOKE ALL ON TYPE "stockify"."movement_type" FROM PUBLIC, "anon", "authenticated", "stockify_runtime";
GRANT USAGE ON TYPE "stockify"."movement_type" TO "stockify_runtime";

REVOKE ALL ON TABLE "stockify"."warehouse" FROM PUBLIC, "anon", "authenticated", "stockify_runtime";
ALTER TABLE "stockify"."warehouse" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "warehouse_runtime_select" ON "stockify"."warehouse" FOR SELECT TO "stockify_runtime" USING (organization_id = 1);
CREATE POLICY "warehouse_runtime_insert" ON "stockify"."warehouse" FOR INSERT TO "stockify_runtime" WITH CHECK (organization_id = 1);
CREATE POLICY "warehouse_runtime_update" ON "stockify"."warehouse" FOR UPDATE TO "stockify_runtime" USING (organization_id = 1) WITH CHECK (organization_id = 1);
GRANT SELECT, INSERT ON TABLE "stockify"."warehouse" TO "stockify_runtime";
GRANT UPDATE (code, name, address, description, is_active, updated_at) ON TABLE "stockify"."warehouse" TO "stockify_runtime";

REVOKE ALL ON TABLE "stockify"."inventory_balance" FROM PUBLIC, "anon", "authenticated", "stockify_runtime";
ALTER TABLE "stockify"."inventory_balance" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "inventory_balance_runtime_select" ON "stockify"."inventory_balance" FOR SELECT TO "stockify_runtime" USING (organization_id = 1);
CREATE POLICY "inventory_balance_runtime_insert" ON "stockify"."inventory_balance" FOR INSERT TO "stockify_runtime" WITH CHECK (organization_id = 1);
CREATE POLICY "inventory_balance_runtime_update" ON "stockify"."inventory_balance" FOR UPDATE TO "stockify_runtime" USING (organization_id = 1) WITH CHECK (organization_id = 1);
GRANT SELECT, INSERT ON TABLE "stockify"."inventory_balance" TO "stockify_runtime";
GRANT UPDATE (quantity_on_hand, posting_sequence, updated_at) ON TABLE "stockify"."inventory_balance" TO "stockify_runtime";

REVOKE ALL ON TABLE "stockify"."stock_movement" FROM PUBLIC, "anon", "authenticated", "stockify_runtime";
ALTER TABLE "stockify"."stock_movement" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "stock_movement_runtime_select" ON "stockify"."stock_movement" FOR SELECT TO "stockify_runtime" USING (organization_id = 1);
CREATE POLICY "stock_movement_runtime_insert" ON "stockify"."stock_movement" FOR INSERT TO "stockify_runtime" WITH CHECK (organization_id = 1);
GRANT SELECT, INSERT ON TABLE "stockify"."stock_movement" TO "stockify_runtime";

COMMIT;
