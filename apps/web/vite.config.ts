import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const envDir = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig(({ command, mode }) => {
  const { VITE_API_URL } = loadEnv(mode, envDir, "VITE_API_URL");
  if (command === "build" && VITE_API_URL) {
    const url = URL.parse(VITE_API_URL);
    if (url?.protocol !== "https:" || VITE_API_URL !== url.origin)
      throw new Error(
        "VITE_API_URL untuk build harus berupa origin HTTPS. Kosongkan untuk same-origin.",
      );
  }
  return {
    envPrefix: "VITE_API_URL",
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    server: {
      host: "localhost",
      port: 5173,
      strictPort: true,
    },
  };
});
