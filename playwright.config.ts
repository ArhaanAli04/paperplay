import { defineConfig, devices } from "@playwright/test";

/** The app here, or one that's already online:  ADDRESS=https://... npx playwright test online.spec --project=phone --project=laptop */
const online = process.env.ADDRESS;
/** Where sign-in.setup.ts keeps the owner's sign-in of the test copy. Nobody can sign in as the real one. */
export const OWNERS = "test-results/owner.json";
const signedIn = online ? {} : { dependencies: ["sign-in"] };
const state = online ? {} : { storageState: OWNERS };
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
    { name: "sign-in", testMatch: "sign-in.setup.ts" },
    {
      name: "phone",
      ...signedIn,
      use: { ...devices["iPhone 15"], ...state, viewport: { width: 390, height: 844 } },
    },
    {
      name: "laptop",
      ...signedIn,
      use: { ...devices["Desktop Chrome"], ...state, viewport: { width: 1366, height: 768 } },
    },
    {
      // Only Chromium can be slowed down
      name: "slow phone",
      testMatch: "*.speed.ts",
      dependencies: ["phone", "laptop"],
      use: { ...devices["Pixel 7"], ...state, viewport: { width: 390, height: 844 }, trace: "off" },
    },
  ],
  webServer: online ? [] : [
    // The built app as Cloudflare sends it, with the service beside it
    { command: "npm run service", url: address, reuseExistingServer: !process.env.CI },
    // Stands in for Neon and Google
    { command: "npm run sign-in", url: "http://127.0.0.1:4175/auth/.well-known/jwks.json", reuseExistingServer: !process.env.CI },
    // Stands in for the agent server
    { command: "npm run agents", url: "http://127.0.0.1:4176/health", reuseExistingServer: !process.env.CI },
    // The pages for testing. They aren't in the app
    { command: "npm run gallery:built", url: "http://127.0.0.1:4174", reuseExistingServer: !process.env.CI },
  ],
});
