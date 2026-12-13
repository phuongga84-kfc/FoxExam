import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig(({ mode }) => ({
  // Keep Vite's optimizer cache out of node_modules/.vite, where Windows
  // file scanners and other running Vite instances can lock files on refresh.
  cacheDir: "../.local/vite-frontend",
  build: { target: "es2022" },
  plugins: [react()],
  server: { proxy: { "/api": process.env.DEV_API_PROXY || loadEnv(mode, process.cwd(), "DEV_API_PROXY").DEV_API_PROXY || "http://127.0.0.1:4000" } },
}));
