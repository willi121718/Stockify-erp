import { PrismaPg } from "@prisma/adapter-pg";
import type { Pool } from "pg";
import { PrismaClient } from "../generated/prisma/client.js";

export function createDatabase(source: string | Pool) {
  const adapter = new PrismaPg(
    typeof source === "string"
      ? {
          connectionString: source,
          max: 3,
          // Opening a TLS session through the pooler can take longer than a query.
          connectionTimeoutMillis: 5_000,
          query_timeout: 2_000,
          statement_timeout: 2_000,
        }
      : source,
    { schema: "stockify" },
  );

  return new PrismaClient({ adapter });
}

export function createDatabaseCheck(database: PrismaClient) {
  return async () => {
    const [row] = await database.$queryRaw<{ organization: number | null }[]>`
      SELECT (SELECT id FROM stockify.organization WHERE id = 1) AS organization,
             EXISTS (SELECT 1 FROM stockify.security_audit LIMIT 1) AS has_audit
    `;
    if (row?.organization !== 1) throw new Error("Organisasi tidak tersedia.");
  };
}
