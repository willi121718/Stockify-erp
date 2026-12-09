BEGIN;

-- CreateEnum
CREATE TYPE "stockify"."role" AS ENUM ('ADMIN', 'WAREHOUSE', 'PURCHASING', 'SALES', 'MANAGER');

-- CreateTable
CREATE TABLE "stockify"."user" (
    "id" UUID NOT NULL,
    "organization_id" SMALLINT NOT NULL DEFAULT 1,
    "email" VARCHAR(254) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "stockify"."role" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "must_change_password" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stockify"."session" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "session_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "stockify"."user"("email");

-- CreateIndex
CREATE INDEX "user_organization_id_role_is_active_idx" ON "stockify"."user"("organization_id", "role", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "session_token_hash_key" ON "stockify"."session"("token_hash");

-- CreateIndex
CREATE INDEX "session_user_id_revoked_at_idx" ON "stockify"."session"("user_id", "revoked_at");

-- AddForeignKey
ALTER TABLE "stockify"."user" ADD CONSTRAINT "user_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "stockify"."organization"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stockify"."session" ADD CONSTRAINT "session_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "stockify"."user"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "stockify"."user"
    ADD CONSTRAINT "user_email_normalized" CHECK ("email" <> '' AND "email" = lower(btrim("email")));

ALTER TABLE "stockify"."session"
    ADD CONSTRAINT "session_token_hash_hex" CHECK ("token_hash" ~ '^[0-9a-f]{64}$'),
    ADD CONSTRAINT "session_expiry_after_creation" CHECK ("expires_at" > "created_at");

REVOKE ALL ON TYPE "stockify"."role" FROM PUBLIC, "anon", "authenticated", "stockify_runtime";
REVOKE ALL ON TABLE "stockify"."user", "stockify"."session" FROM PUBLIC, "anon", "authenticated", "stockify_runtime";

ALTER TABLE "stockify"."user" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stockify"."session" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "user_runtime_read" ON "stockify"."user" FOR SELECT TO "stockify_runtime" USING (true);
CREATE POLICY "user_runtime_create" ON "stockify"."user" FOR INSERT TO "stockify_runtime" WITH CHECK (true);
CREATE POLICY "user_runtime_update" ON "stockify"."user" FOR UPDATE TO "stockify_runtime" USING (true) WITH CHECK (true);
CREATE POLICY "session_runtime_read" ON "stockify"."session" FOR SELECT TO "stockify_runtime" USING (true);
CREATE POLICY "session_runtime_create" ON "stockify"."session" FOR INSERT TO "stockify_runtime" WITH CHECK (true);
CREATE POLICY "session_runtime_revoke" ON "stockify"."session" FOR UPDATE TO "stockify_runtime" USING (true) WITH CHECK (true);

GRANT USAGE ON TYPE "stockify"."role" TO "stockify_runtime";
GRANT SELECT, INSERT ON TABLE "stockify"."user", "stockify"."session" TO "stockify_runtime";
GRANT UPDATE ("name", "role", "is_active", "password_hash", "must_change_password", "updated_at") ON TABLE "stockify"."user" TO "stockify_runtime";
GRANT UPDATE ("revoked_at") ON TABLE "stockify"."session" TO "stockify_runtime";

COMMIT;
