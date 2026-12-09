BEGIN;

-- CreateTable
CREATE TABLE "stockify"."category" (
    "id" UUID NOT NULL,
    "organization_id" SMALLINT NOT NULL DEFAULT 1,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(500),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stockify"."unit" (
    "id" UUID NOT NULL,
    "organization_id" SMALLINT NOT NULL DEFAULT 1,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "unit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stockify"."product" (
    "id" UUID NOT NULL,
    "organization_id" SMALLINT NOT NULL DEFAULT 1,
    "sku" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "category_id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "purchase_price" DECIMAL(18,2) NOT NULL,
    "selling_price" DECIMAL(18,2) NOT NULL,
    "minimum_stock" DECIMAL(18,3) NOT NULL,
    "description" VARCHAR(500),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stockify"."supplier" (
    "id" UUID NOT NULL,
    "organization_id" SMALLINT NOT NULL DEFAULT 1,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "contact_name" VARCHAR(120),
    "email" VARCHAR(254),
    "phone" VARCHAR(40),
    "address" VARCHAR(500),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stockify"."customer" (
    "id" UUID NOT NULL,
    "organization_id" SMALLINT NOT NULL DEFAULT 1,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "contact_name" VARCHAR(120),
    "email" VARCHAR(254),
    "phone" VARCHAR(40),
    "address" VARCHAR(500),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "category_organization_id_id_key" ON "stockify"."category"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "category_organization_id_code_key" ON "stockify"."category"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "unit_organization_id_id_key" ON "stockify"."unit"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "unit_organization_id_code_key" ON "stockify"."unit"("organization_id", "code");

-- CreateIndex
CREATE INDEX "product_organization_id_category_id_is_active_idx" ON "stockify"."product"("organization_id", "category_id", "is_active");

-- CreateIndex
CREATE INDEX "product_organization_id_unit_id_is_active_idx" ON "stockify"."product"("organization_id", "unit_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "product_organization_id_sku_key" ON "stockify"."product"("organization_id", "sku");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_organization_id_code_key" ON "stockify"."supplier"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "customer_organization_id_code_key" ON "stockify"."customer"("organization_id", "code");

-- AddForeignKey
ALTER TABLE "stockify"."category" ADD CONSTRAINT "category_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "stockify"."organization"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stockify"."unit" ADD CONSTRAINT "unit_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "stockify"."organization"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stockify"."product" ADD CONSTRAINT "product_organization_id_category_id_fkey" FOREIGN KEY ("organization_id", "category_id") REFERENCES "stockify"."category"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stockify"."product" ADD CONSTRAINT "product_organization_id_unit_id_fkey" FOREIGN KEY ("organization_id", "unit_id") REFERENCES "stockify"."unit"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stockify"."product" ADD CONSTRAINT "product_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "stockify"."organization"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stockify"."supplier" ADD CONSTRAINT "supplier_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "stockify"."organization"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stockify"."customer" ADD CONSTRAINT "customer_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "stockify"."organization"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "stockify"."category"
    ADD CONSTRAINT "category_name_required" CHECK (btrim("name") <> ''),
    ADD CONSTRAINT "category_normalized_code" CHECK ("code" COLLATE "C" ~ '^[A-Z0-9][A-Z0-9._-]{0,39}$');

ALTER TABLE "stockify"."unit"
    ADD CONSTRAINT "unit_name_required" CHECK (btrim("name") <> ''),
    ADD CONSTRAINT "unit_normalized_code" CHECK ("code" COLLATE "C" ~ '^[A-Z0-9][A-Z0-9._-]{0,39}$');

ALTER TABLE "stockify"."product"
    ADD CONSTRAINT "product_name_required" CHECK (btrim("name") <> ''),
    ADD CONSTRAINT "product_normalized_code" CHECK ("sku" COLLATE "C" ~ '^[A-Z0-9][A-Z0-9._-]{0,39}$');

ALTER TABLE "stockify"."supplier"
    ADD CONSTRAINT "supplier_name_required" CHECK (btrim("name") <> ''),
    ADD CONSTRAINT "supplier_normalized_code" CHECK ("code" COLLATE "C" ~ '^[A-Z0-9][A-Z0-9._-]{0,39}$');

ALTER TABLE "stockify"."customer"
    ADD CONSTRAINT "customer_name_required" CHECK (btrim("name") <> ''),
    ADD CONSTRAINT "customer_normalized_code" CHECK ("code" COLLATE "C" ~ '^[A-Z0-9][A-Z0-9._-]{0,39}$');

ALTER TABLE "stockify"."product"
    ADD CONSTRAINT "product_purchase_price_nonnegative" CHECK ("purchase_price" >= 0 AND "purchase_price" <> 'NaN'::numeric),
    ADD CONSTRAINT "product_selling_price_nonnegative" CHECK ("selling_price" >= 0 AND "selling_price" <> 'NaN'::numeric),
    ADD CONSTRAINT "product_minimum_stock_nonnegative" CHECK ("minimum_stock" >= 0 AND "minimum_stock" <> 'NaN'::numeric);

REVOKE ALL ON TABLE "stockify"."category" FROM PUBLIC, "anon", "authenticated", "stockify_runtime";
ALTER TABLE "stockify"."category" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "category_runtime_select" ON "stockify"."category" FOR SELECT TO "stockify_runtime" USING (organization_id = 1);
CREATE POLICY "category_runtime_insert" ON "stockify"."category" FOR INSERT TO "stockify_runtime" WITH CHECK (organization_id = 1);
CREATE POLICY "category_runtime_update" ON "stockify"."category" FOR UPDATE TO "stockify_runtime" USING (organization_id = 1) WITH CHECK (organization_id = 1);
GRANT SELECT, INSERT ON TABLE "stockify"."category" TO "stockify_runtime";
GRANT UPDATE (code, name, description, is_active, updated_at) ON TABLE "stockify"."category" TO "stockify_runtime";

REVOKE ALL ON TABLE "stockify"."unit" FROM PUBLIC, "anon", "authenticated", "stockify_runtime";
ALTER TABLE "stockify"."unit" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "unit_runtime_select" ON "stockify"."unit" FOR SELECT TO "stockify_runtime" USING (organization_id = 1);
CREATE POLICY "unit_runtime_insert" ON "stockify"."unit" FOR INSERT TO "stockify_runtime" WITH CHECK (organization_id = 1);
CREATE POLICY "unit_runtime_update" ON "stockify"."unit" FOR UPDATE TO "stockify_runtime" USING (organization_id = 1) WITH CHECK (organization_id = 1);
GRANT SELECT, INSERT ON TABLE "stockify"."unit" TO "stockify_runtime";
GRANT UPDATE (code, name, is_active, updated_at) ON TABLE "stockify"."unit" TO "stockify_runtime";

REVOKE ALL ON TABLE "stockify"."product" FROM PUBLIC, "anon", "authenticated", "stockify_runtime";
ALTER TABLE "stockify"."product" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "product_runtime_select" ON "stockify"."product" FOR SELECT TO "stockify_runtime" USING (organization_id = 1);
CREATE POLICY "product_runtime_insert" ON "stockify"."product" FOR INSERT TO "stockify_runtime" WITH CHECK (organization_id = 1);
CREATE POLICY "product_runtime_update" ON "stockify"."product" FOR UPDATE TO "stockify_runtime" USING (organization_id = 1) WITH CHECK (organization_id = 1);
GRANT SELECT, INSERT ON TABLE "stockify"."product" TO "stockify_runtime";
GRANT UPDATE (sku, name, category_id, unit_id, purchase_price, selling_price, minimum_stock, description, is_active, updated_at) ON TABLE "stockify"."product" TO "stockify_runtime";

REVOKE ALL ON TABLE "stockify"."supplier" FROM PUBLIC, "anon", "authenticated", "stockify_runtime";
ALTER TABLE "stockify"."supplier" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "supplier_runtime_select" ON "stockify"."supplier" FOR SELECT TO "stockify_runtime" USING (organization_id = 1);
CREATE POLICY "supplier_runtime_insert" ON "stockify"."supplier" FOR INSERT TO "stockify_runtime" WITH CHECK (organization_id = 1);
CREATE POLICY "supplier_runtime_update" ON "stockify"."supplier" FOR UPDATE TO "stockify_runtime" USING (organization_id = 1) WITH CHECK (organization_id = 1);
GRANT SELECT, INSERT ON TABLE "stockify"."supplier" TO "stockify_runtime";
GRANT UPDATE (code, name, contact_name, email, phone, address, is_active, updated_at) ON TABLE "stockify"."supplier" TO "stockify_runtime";

REVOKE ALL ON TABLE "stockify"."customer" FROM PUBLIC, "anon", "authenticated", "stockify_runtime";
ALTER TABLE "stockify"."customer" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "customer_runtime_select" ON "stockify"."customer" FOR SELECT TO "stockify_runtime" USING (organization_id = 1);
CREATE POLICY "customer_runtime_insert" ON "stockify"."customer" FOR INSERT TO "stockify_runtime" WITH CHECK (organization_id = 1);
CREATE POLICY "customer_runtime_update" ON "stockify"."customer" FOR UPDATE TO "stockify_runtime" USING (organization_id = 1) WITH CHECK (organization_id = 1);
GRANT SELECT, INSERT ON TABLE "stockify"."customer" TO "stockify_runtime";
GRANT UPDATE (code, name, contact_name, email, phone, address, is_active, updated_at) ON TABLE "stockify"."customer" TO "stockify_runtime";

COMMIT;
