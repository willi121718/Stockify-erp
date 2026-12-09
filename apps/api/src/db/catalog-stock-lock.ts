import type { Prisma } from "../generated/prisma/client.js";

// Preserve the catalog lock namespace used since WP-C01.
const catalogLockNamespace = 873153105;

export async function lockCatalogStock(
  tx: Prisma.TransactionClient,
  organizationId: number,
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${catalogLockNamespace}::integer, ${organizationId}::integer)`;
}

export async function tryCatalogStockLock(
  tx: Prisma.TransactionClient,
  organizationId: number,
) {
  const [result] = await tx.$queryRaw<{ locked: boolean }[]>`
    SELECT pg_try_advisory_xact_lock(${catalogLockNamespace}::integer, ${organizationId}::integer) AS locked
  `;
  return result?.locked === true;
}
