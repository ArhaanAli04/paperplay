import { defineConfig, devices } from "@playwright/test";

/** The app here, or one that's already online:  ADDRESS=https://... npx playwright test app.spec home.spec --project=phone --project=laptop */
const online = process.env.ADDRESS;
const address = online ?? "http://127.0.0.1:4173";

/** The two sizes that every screen has to work at. PLAN.md, part 8. */
export default defineConfig({
  testDir: "tests/screens",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: address, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    {
      name: "phone",
      use: { ...devices["iPhone 15"], viewport: { width: 390, height: 844 } },
    },
    {
      name: "laptop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 768 } },
    },
    {
      // Only Chromium can be slowed down
      name: "slow phone",
      testMatch: "*.speed.ts",
      dependencies: ["phone", "laptop"],
      use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, trace: "off" },
    },
  ],
  webServer: online ? [] : [
    // The built app as Cloudflare sends it, with the service beside it
    { command: "npm run service", url: address, reuseExistingServer: !process.env.CI },
    // The pages for testing. They aren't in the app
    { command: "npm run gallery:built", url: "http://127.0.0.1:4174", reuseExistingServer: !process.env.CI },
  ],
});
