BEGIN;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "stockify";

-- CreateTable
CREATE TABLE "stockify"."organization" (
    "id" SMALLINT NOT NULL DEFAULT 1,
    "name" VARCHAR(120) NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'IDR',
    "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Jakarta',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_pkey" PRIMARY KEY ("id")
);

-- MVP permits one organization with a fixed identity and IDR currency.
ALTER TABLE "stockify"."organization"
    ADD CONSTRAINT "organization_singleton" CHECK ("id" = 1),
    ADD CONSTRAINT "organization_currency_idr" CHECK ("currency" = 'IDR');

REVOKE ALL ON SCHEMA "stockify" FROM PUBLIC, "anon", "authenticated", "stockify_runtime";
REVOKE ALL ON TABLE "stockify"."organization" FROM PUBLIC, "anon", "authenticated", "stockify_runtime";

ALTER TABLE "stockify"."organization" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "organization_runtime_select"
    ON "stockify"."organization"
    FOR SELECT TO "stockify_runtime"
    USING (true);

GRANT USAGE ON SCHEMA "stockify" TO "stockify_runtime";
GRANT SELECT ON TABLE "stockify"."organization" TO "stockify_runtime";

COMMIT;
