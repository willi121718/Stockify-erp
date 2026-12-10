import { createServer } from "node:http";
import { accessSync, constants } from "node:fs";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { createDatabase } from "./db/client.js";
import { readServerConfig } from "./config.js";

function startServer() {
  const {
    host,
    port,
    webOrigin,
    databaseUrl,
    production,
    trustedProxies,
    serveWeb,
  } = readServerConfig();
  const frontendRoot = serveWeb
    ? fileURLToPath(new URL("../../web/dist/", import.meta.url))
    : undefined;
  if (frontendRoot) {
    try {
      accessSync(
        new URL("../../web/dist/index.html", import.meta.url),
        constants.R_OK,
      );
    } catch {
      throw new Error(
        "Build frontend belum tersedia. Jalankan build workspace terlebih dahulu.",
      );
    }
  }
  const database = databaseUrl ? createDatabase(databaseUrl) : undefined;
  const checkDatabase = database
    ? async () => {
        const [row] = await database.$queryRaw<
          { organization: number | null }[]
        >`
          SELECT (SELECT id FROM stockify.organization WHERE id = 1) AS organization,
                 EXISTS (SELECT 1 FROM stockify.security_audit LIMIT 1) AS has_audit
        `;
        if (row?.organization !== 1)
          throw new Error("Organisasi tidak tersedia.");
      }
    : undefined;
  const server = createServer(
    { maxHeaderSize: 8192, headersTimeout: 10_000, requestTimeout: 15_000 },
    createApp(
      webOrigin,
      checkDatabase,
      database,
      { production, trustedProxies },
      frontendRoot,
    ),
  );

  let stopping = false;
  async function shutdown() {
    if (stopping) return;
    stopping = true;
    const deadline = setTimeout(() => {
      console.error("Batas waktu penghentian Stockify API terlampaui.");
      process.exit(1);
    }, 8_000);

    try {
      await new Promise<void>((resolve, reject) => {
        server.close((error: NodeJS.ErrnoException | undefined) => {
          if (error && error.code !== "ERR_SERVER_NOT_RUNNING") {
            reject(error);
            return;
          }
          resolve();
        });
      });
    } catch {
      console.error("Stockify API gagal menutup HTTP server.");
      process.exitCode = 1;
    } finally {
      try {
        await database?.$disconnect();
      } catch {
        console.error("Stockify API gagal menutup koneksi database.");
        process.exitCode = 1;
      }
      clearTimeout(deadline);
      console.log("Stockify API dihentikan.");
    }
  }

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  server.once("listening", () => {
    console.log(`Stockify API tersedia pada port ${port}.`);
  });
  server.once("error", () => {
    console.error("Stockify API gagal membuka HTTP listener.");
    process.exitCode = 1;
    void shutdown();
  });
  server.listen(port, host);
}

try {
  startServer();
} catch (error) {
  console.error(
    "Stockify API gagal dimulai.",
    error instanceof Error ? error.message : "Kesalahan konfigurasi.",
  );
  process.exitCode = 1;
}
