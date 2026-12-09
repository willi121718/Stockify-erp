import { createDatabase } from "../src/db/client.js";
import { readDatabaseUrl } from "../src/db/env.js";

async function seed() {
  const url = readDatabaseUrl("migration");
  if (!url) throw new Error("Koneksi seed belum dikonfigurasi.");
  const database = createDatabase(url);

  try {
    const { count } = await database.organization.createMany({
      data: {
        id: 1,
        name: "Stockify ERP Demo",
        currency: "IDR",
        timezone: "Asia/Jakarta",
      },
      skipDuplicates: true,
    });
    console.log(
      count ? "Organisasi demo dibuat." : "Organisasi sudah tersedia.",
    );
  } finally {
    await database.$disconnect();
  }
}

seed().catch(() => {
  console.error(
    "Seed organisasi gagal. Periksa konfigurasi dan status migrasi.",
  );
  process.exitCode = 1;
});
