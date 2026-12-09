import type { Prisma } from "../generated/prisma/client.js";

// Preserve the catalog lock namespace used since WP-C01.
export async function lockCatalogStock(
  tx: Prisma.TransactionClient,
  organizationId: number,
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(873153105, ${organizationId}::integer)`;
}
