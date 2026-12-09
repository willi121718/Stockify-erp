import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

export function createDatabase(connectionString: string) {
  const adapter = new PrismaPg(
    {
      connectionString,
      max: 3,
      connectionTimeoutMillis: 2_000,
      query_timeout: 2_000,
      statement_timeout: 2_000,
    },
    { schema: "stockify" },
  );

  return new PrismaClient({ adapter });
}
