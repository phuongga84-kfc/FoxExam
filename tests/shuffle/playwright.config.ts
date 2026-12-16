import { config } from "../../playwright.config";
const base = config();
export default {
  ...base,
  testDir: ".",
  testMatch: "mixed.spec.ts",
  timeout: 900000,
  webServer: undefined,
  reporter: "list",
  outputDir: "../../reports/shuffle/latest-traces",
  use: {
    ...base.use,
    trace: "retain-on-failure",
    video: "off",
    actionTimeout: 12000,
  },
};
