import { spawn } from "node:child_process";
import { once } from "node:events";

Object.assign(process.env, {
  FOX_E2E_API_PORT: "4368",
  FOX_E2E_WEB_PORT: "5368",
  VITE_API_URL: "/api",
  DEV_API_PROXY: "http://127.0.0.1:4368",
});
await import("../../backend/test/browser-server.ts");
const { createServer } = await import("vite");
const server = await createServer({
  root: "frontend",
  cacheDir: "../.local/vite-practice",
  server: { host: "127.0.0.1", port: 5368, strictPort: true },
});
await server.listen();
const child = spawn(process.execPath, ["tests/practice/check.mjs", "after"], {
  stdio: "inherit",
});
const [code] = await once(child, "exit");
await server.close();
process.exit(code ?? 1);
