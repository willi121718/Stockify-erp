import { createServer } from "node:http";
import { createApp } from "./app.js";
import { createDatabase } from "./db/client.js";
import { readDatabaseUrl } from "./db/env.js";

function startServer() {
  const portText = process.env.PORT ?? "3001";
  const port = Number(portText);
  if (!/^\d+$/.test(portText) || port < 1 || port > 65535) {
    throw new Error("PORT harus berupa bilangan bulat antara 1 dan 65535.");
  }

  const webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:5173";
  const origin = URL.parse(webOrigin);
  if (
    !origin ||
    !["http:", "https:"].includes(origin.protocol) ||
    webOrigin !== origin.origin
  ) {
    throw new Error("WEB_ORIGIN harus berupa satu origin HTTP(S) tanpa path.");
  }

  if (process.env.NODE_ENV === "production" && origin.protocol !== "https:") {
    throw new Error("WEB_ORIGIN wajib HTTPS pada production.");
  }

  const databaseUrl = readDatabaseUrl("runtime");
  const database = databaseUrl ? createDatabase(databaseUrl) : undefined;
  const checkDatabase = database
    ? () => database.$queryRaw`SELECT id FROM stockify.organization LIMIT 1`
    : undefined;
  const server = createServer(createApp(webOrigin, checkDatabase, database));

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
    console.log(`Stockify API tersedia di http://localhost:${port}/api/health`);
  });
  server.once("error", (error) => {
    console.error(
      `Stockify API gagal listen pada port ${port}: ${error.message}`,
    );
    process.exitCode = 1;
    void shutdown();
  });
  server.listen(port, "localhost");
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
