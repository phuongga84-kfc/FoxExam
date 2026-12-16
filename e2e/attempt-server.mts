import { spawn } from "node:child_process";
import { once } from "node:events";
process.env.FOX_E2E_API_PORT ??= "4254";
process.env.FOX_E2E_WEB_PORT ??= "5254";
process.env.FOX_ATTEMPT_AUDIT ??= "1";
Object.assign(process.env, {
  VITE_API_URL: "/api",
  DEV_API_PROXY: "http://127.0.0.1:" + process.env.FOX_E2E_API_PORT,
});
await import("../backend/test/browser-server.ts");
const { createServer } = await import("vite");
const v = await createServer({
  root: "frontend",
  cacheDir: "../.local/vite-attempt54",
  server: {
    host: "127.0.0.1",
    port: Number(process.env.FOX_E2E_WEB_PORT),
    strictPort: true,
  },
});
await v.listen();
const runner = spawn(
  process.execPath,
  [
    "node_modules/@playwright/test/cli.js",
    "test",
    "-c",
    "e2e/attempt-ui.config.ts",
    "attempt-ui.spec.ts",
    ...process.argv.slice(2),
  ],
  { stdio: "inherit" },
);
const [exitCode] = await once(runner, "exit");
await v.close();
process.exit(exitCode);
