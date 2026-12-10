BEGIN;

CREATE TABLE "stockify"."security_audit" (
    "id" UUID NOT NULL,
    "organization_id" SMALLINT NOT NULL,
    "actor_id" UUID NOT NULL,
    "target_user_id" UUID,
    "action" VARCHAR(40) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "security_audit_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "security_audit_actor_fkey" FOREIGN KEY ("organization_id", "actor_id")
        REFERENCES "stockify"."user"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT "security_audit_target_fkey" FOREIGN KEY ("organization_id", "target_user_id")
        REFERENCES "stockify"."user"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT "security_audit_action_target" CHECK (
        ("action" = 'ORGANIZATION_NAME_CHANGED' AND "target_user_id" IS NULL)
        OR ("action" IN ('USER_CREATED', 'USER_NAME_CHANGED', 'USER_ROLE_CHANGED',
            'USER_STATUS_CHANGED', 'USER_PASSWORD_RESET', 'PASSWORD_CHANGED')
            AND "target_user_id" IS NOT NULL)
    )
);
CREATE INDEX "security_audit_organization_id_created_at_id_idx"
    ON "stockify"."security_audit" ("organization_id", "created_at", "id");
CREATE INDEX "security_audit_organization_id_actor_id_idx"
    ON "stockify"."security_audit" ("organization_id", "actor_id");
CREATE INDEX "security_audit_organization_id_target_user_id_idx"
    ON "stockify"."security_audit" ("organization_id", "target_user_id");

REVOKE ALL ON TABLE "stockify"."security_audit" FROM PUBLIC, "anon", "authenticated", "stockify_runtime";
ALTER TABLE "stockify"."security_audit" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "security_audit_runtime_read"
    ON "stockify"."security_audit" FOR SELECT TO "stockify_runtime" USING ("organization_id" = 1);
CREATE POLICY "security_audit_runtime_append"
    ON "stockify"."security_audit" FOR INSERT TO "stockify_runtime" WITH CHECK ("organization_id" = 1);
GRANT SELECT ON TABLE "stockify"."security_audit" TO "stockify_runtime";
GRANT INSERT ("id", "organization_id", "actor_id", "target_user_id", "action")
    ON TABLE "stockify"."security_audit" TO "stockify_runtime";

CREATE POLICY "organization_runtime_update_name"
    ON "stockify"."organization" FOR UPDATE TO "stockify_runtime"
    USING ("id" = 1) WITH CHECK ("id" = 1);
GRANT UPDATE ("name", "updated_at") ON TABLE "stockify"."organization" TO "stockify_runtime";

COMMIT;

