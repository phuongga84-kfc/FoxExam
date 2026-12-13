import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const lockfileHash = createHash("sha256")
  .update(readFileSync(new URL("../package-lock.json", import.meta.url)))
  .digest("hex")
  .slice(0, 16);

export default defineConfig(({ mode }) => ({
  // Keep the previous optimizer cache when a lockfile change requires a rebuild.
  cacheDir: `../.local/vite-frontend/${mode}-${lockfileHash}`,
  build: { target: "es2022" },
  plugins: [react()],
  server: { proxy: { "/api": process.env.DEV_API_PROXY || loadEnv(mode, process.cwd(), "DEV_API_PROXY").DEV_API_PROXY || "http://127.0.0.1:4000" } },
}));
