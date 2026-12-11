const allowedOptions = new Set(["schema", "sslmode", "sslrootcert"]);

export function readDatabaseUrl(
  connection: "runtime" | "migration" | "transaction-runtime",
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  const variable = connection === "migration" ? "DIRECT_URL" : "DATABASE_URL";
  const value = env[variable]?.trim();
  if (!value) return undefined;

  const ref = env.SUPABASE_PROJECT_REF?.trim();
  if (!ref || !/^[a-z0-9]{20}$/.test(ref)) {
    throw new Error(
      "SUPABASE_PROJECT_REF harus berisi referensi proyek Supabase.",
    );
  }

  const role = connection === "migration" ? "postgres" : "stockify_runtime";
  const url = URL.parse(value);
  const transaction = connection === "transaction-runtime";
  const endpointMatches =
    (!transaction &&
      url?.hostname === `db.${ref}.supabase.co` &&
      url.username === role) ||
    (url?.hostname.endsWith(".pooler.supabase.com") &&
      url.username === `${role}.${ref}`);

  if (
    !url ||
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !endpointMatches ||
    url.port !== (transaction ? "6543" : "5432") ||
    url.pathname !== "/postgres" ||
    !url.password ||
    url.hash ||
    url.searchParams.get("schema") !== "stockify" ||
    url.searchParams.get("sslmode") !== "verify-full" ||
    (transaction && url.searchParams.has("sslrootcert")) ||
    [...url.searchParams.keys()].some(
      (key) =>
        !allowedOptions.has(key) || url.searchParams.getAll(key).length !== 1,
    )
  ) {
    throw new Error(
      transaction
        ? "DATABASE_URL harus memakai role runtime, transaction pooler proyek terpilih pada port 6543, schema stockify, dan TLS verify-full tanpa path CA lokal."
        : `${variable} harus memakai role yang sesuai, endpoint direct atau session pooler proyek terpilih, port 5432, schema stockify, dan TLS verify-full.`,
    );
  }

  return value;
}

export function toPrismaMigrationUrl(value: string): string {
  const url = new URL(value);
  const certificate = url.searchParams.get("sslrootcert");
  url.searchParams.set("sslmode", "require");
  url.searchParams.set("sslaccept", "strict");
  url.searchParams.delete("sslrootcert");
  if (certificate) url.searchParams.set("sslcert", certificate);
  return url.href;
}
