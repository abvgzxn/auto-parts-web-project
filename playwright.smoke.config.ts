import { defineConfig } from "@playwright/test";

const baseURL = process.env.SMOKE_BASE_URL;

if (!baseURL) {
  throw new Error("SMOKE_BASE_URL must be set explicitly; refusing an implicit production target");
}

export default defineConfig({
  testDir: "./tests/smoke",
  timeout: 30_000,
  reporter: [["list"], ["html", { open: "never", outputFolder: "smoke-report" }]],
  use: {
    baseURL,
    browserName: "chromium",
    trace: "retain-on-failure",
  },
});
