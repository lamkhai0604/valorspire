import { defineConfig } from "vite";

export default defineConfig({
  // Relative paths so a build can be served from any folder.
  base: "./",
  server: { host: "127.0.0.1", port: 5173 },
  build: { target: "es2022", chunkSizeWarningLimit: 800 },
});
