import { config } from "../playwright.config";
export default {
  ...config(),
  use: { ...config().use, video: "off", actionTimeout: 15000 },
  webServer: undefined,
  testDir: ".",
  outputDir: "../.local/attemptUi55",
  reporter: "list",
};
