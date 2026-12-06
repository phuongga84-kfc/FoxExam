import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  timeout: 60000,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:5191",
    channel: process.env.FOX_BROWSER || "chrome",
  },
  webServer: [
    {
      command: "npx --no-install tsx backend/test/browser-server.ts",
      url: "http://127.0.0.1:4191/api/health",
      timeout: 120000,
    },
    {
      command:
        "npm run dev -w frontend -- --host 127.0.0.1 --port 5191 --strictPort",
      url: "http://127.0.0.1:5191",
      env: { VITE_API_URL: "/api", DEV_API_PROXY: "http://127.0.0.1:4191" },
    },
  ],
});
