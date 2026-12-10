import { createDatabase } from "../src/db/client.js";
import { readDatabaseUrl } from "../src/db/env.js";

type RoleBoundary = {
  role: string;
  schema_usage: boolean;
  can_select: boolean;
  can_write_outside_settings: boolean;
  can_edit_settings: boolean;
  audit_access: boolean;
  migration_access: boolean;
};

async function verify() {
  const runtimeUrl = readDatabaseUrl("runtime");
  const migrationUrl = readDatabaseUrl("migration");
  if (!runtimeUrl || !migrationUrl)
    throw new Error("Koneksi verifikasi belum dikonfigurasi.");

  const admin = createDatabase(migrationUrl);
  const runtime = createDatabase(runtimeUrl);
  try {
    const roles = await admin.$queryRaw<RoleBoundary[]>`
      SELECT r.rolname::text AS role,
             has_schema_privilege(r.oid, 'stockify', 'USAGE') AS schema_usage,
             has_any_column_privilege(r.oid, 'stockify.organization', 'SELECT') AS can_select,
             (
               has_any_column_privilege(r.oid, 'stockify.organization', 'INSERT, REFERENCES')
               OR EXISTS (
                 SELECT 1 FROM pg_attribute a
                 WHERE a.attrelid = 'stockify.organization'::regclass AND a.attnum > 0 AND NOT a.attisdropped
                   AND a.attname NOT IN ('name', 'updated_at')
                   AND has_column_privilege(r.oid, a.attrelid, a.attnum, 'UPDATE')
               )
               OR has_table_privilege(r.oid, 'stockify.organization', 'UPDATE')
               OR has_any_column_privilege(r.oid, 'stockify.security_audit', 'UPDATE, REFERENCES')
               OR has_table_privilege(r.oid, 'stockify.security_audit', 'DELETE, TRUNCATE, TRIGGER')
               OR has_column_privilege(r.oid, 'stockify.security_audit', 'created_at', 'INSERT')
               OR has_table_privilege(r.oid, 'stockify.organization', 'DELETE, TRUNCATE, TRIGGER')
               OR has_schema_privilege(r.oid, 'stockify', 'CREATE')
             ) AS can_write_outside_settings,
             (
               has_column_privilege(r.oid, 'stockify.organization', 'name', 'UPDATE')
               AND has_column_privilege(r.oid, 'stockify.organization', 'updated_at', 'UPDATE')
             ) AS can_edit_settings,
             (
               has_table_privilege(r.oid, 'stockify.security_audit', 'SELECT')
               AND has_column_privilege(r.oid, 'stockify.security_audit', 'action', 'INSERT')
             ) AS audit_access,
             has_table_privilege(r.oid, 'stockify._prisma_migrations',
                                 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') AS migration_access
      FROM pg_roles r
      WHERE r.rolname IN ('anon', 'authenticated', 'stockify_runtime')
    `;
    const [boundary] = await admin.$queryRaw<
      { enabled: boolean; restricted: boolean }[]
    >`
      SELECT c.relrowsecurity AND (SELECT relrowsecurity FROM pg_class WHERE oid = 'stockify.security_audit'::regclass) AS enabled,
             NOT (r.rolsuper OR r.rolbypassrls OR r.rolcreaterole OR r.rolcreatedb
                  OR r.rolreplication
                  OR pg_has_role(r.oid, c.relowner, 'MEMBER')) AS restricted
      FROM pg_class c
      CROSS JOIN pg_roles r
      WHERE c.oid = 'stockify.organization'::regclass AND r.rolname = 'stockify_runtime'
    `;

    if (
      roles.length !== 3 ||
      !boundary?.enabled ||
      !boundary.restricted ||
      roles.some(
        ({
          role,
          schema_usage,
          can_select,
          can_write_outside_settings,
          can_edit_settings,
          audit_access,
          migration_access,
        }) =>
          can_write_outside_settings ||
          can_edit_settings !== (role === "stockify_runtime") ||
          audit_access !== (role === "stockify_runtime") ||
          migration_access ||
          schema_usage !== (role === "stockify_runtime") ||
          can_select !== (role === "stockify_runtime"),
      )
    ) {
      console.error("Boundary privilege atau RLS tidak sesuai baseline.");
      process.exitCode = 1;
      return;
    }
    console.log(
      "Boundary database: PASS. RLS, akses audit dan perubahan nama organisasi terbatas pada role runtime.",
    );

    const organizations = await runtime.organization.findMany({
      select: { id: true, currency: true, timezone: true },
    });
    const [organization] = organizations;
    if (
      organizations.length !== 1 ||
      organization?.id !== 1 ||
      organization.currency !== "IDR" ||
      organization.timezone !== "Asia/Jakarta"
    ) {
      console.error("Data organisasi tidak sesuai baseline yang diharapkan.");
      process.exitCode = 1;
      return;
    }

    console.log(
      "Query runtime: 1 organisasi, currency IDR, timezone Asia/Jakarta.",
    );
  } finally {
    await Promise.all([runtime.$disconnect(), admin.$disconnect()]);
  }
}

verify().catch(() => {
  console.error(
    "Verifikasi database gagal. Periksa konfigurasi dan status migrasi.",
  );
  process.exitCode = 1;
});
