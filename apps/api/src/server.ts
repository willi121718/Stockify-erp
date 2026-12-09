import { createApp } from "./app.js";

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

  const server = createApp(webOrigin).listen(port, "localhost");
  server.once("listening", () => {
    console.log(`Stockify API tersedia di http://localhost:${port}/api/health`);
  });
  server.once("error", (error) => {
    console.error(
      `Stockify API gagal listen pada port ${port}: ${error.message}`,
    );
    process.exitCode = 1;
  });
}

try {
  startServer();
} catch (error) {
  console.error(
    "Stockify API gagal dimulai.",
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
}
