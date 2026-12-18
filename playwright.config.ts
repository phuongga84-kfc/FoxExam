import { defineConfig } from "@playwright/test";
const api = "http://127.0.0.1:" + Number(process.env.FOX_E2E_API_PORT || 4191);
const port = Number(process.env.FOX_E2E_WEB_PORT || 5191);
const baseURL = "http://127.0.0.1:" + port;
const browserName =
  process.env.FOX_BROWSER_NAME === "firefox"
    ? "firefox"
    : process.env.FOX_BROWSER_NAME === "webkit"
      ? "webkit"
      : "chromium";
export function config(qa = false) {
  return defineConfig({
    testDir: qa ? "./tests/foxexam" : "./e2e",
    timeout: 90000,
    expect: { timeout: 12000 },
    workers: 1,
    forbidOnly: !!process.env.CI,
    reporter: [
      ["list"],
      [
        "html",
        {
          open: "never",
          outputFolder:
            "playwright-report/" +
            browserName +
            (qa ? "/qa" : "/learning-" + port),
        },
      ],
    ],
    outputDir:
      "test-results/" + browserName + (qa ? "/qa" : "/learning-" + port),
    use: {
      baseURL,
      browserName,
      channel:
        browserName === "chromium"
          ? process.env.FOX_BROWSER ||
            (process.platform === "win32" ? "chrome" : "chromium")
          : undefined,
      screenshot: "only-on-failure",
      video: "retain-on-failure",
      trace: "off",
    },
    webServer: [
      ...(!qa
        ? [
            {
              command: "npx --no-install tsx backend/test/browser-server.ts",
              url: api + "/api/health",
              timeout: 120000,
            },
          ]
        : []),
      {
        command:
          "npm run dev -w frontend -- --host 127.0.0.1 --port " +
          port +
          " --strictPort",
        url: baseURL,
        env: { VITE_API_URL: "/api", DEV_API_PROXY: api },
        timeout: 120000,
      },
    ],
  });
}
export default config();
