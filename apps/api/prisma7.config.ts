import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { defineConfig } from "prisma/config";
import { readDatabaseUrl, toPrismaMigrationUrl } from "./src/db/env.js";

const localEnv = new URL("./.env", import.meta.url);
if (existsSync(localEnv)) loadEnvFile(localEnv);

const migrationUrl = readDatabaseUrl("migration");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: { url: migrationUrl && toPrismaMigrationUrl(migrationUrl) },
});
