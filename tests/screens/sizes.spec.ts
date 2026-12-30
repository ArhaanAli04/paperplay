import { expect, test } from "@playwright/test";

/** Makes sure that the two test devices are what PLAN.md asks for. A wrong setting here would make every other test lie. */
test("the phone and the laptop are what they should be", async ({ page, browserName, hasTouch }, info) => {
  await page.goto("/");
  const size = await page.evaluate(() => [window.innerWidth, window.innerHeight]);
  if (info.project.name === "phone") {
    expect([browserName, hasTouch, ...size]).toEqual(["webkit", true, 390, 844]);
  } else {
    expect([browserName, hasTouch, ...size]).toEqual(["chromium", false, 1366, 768]);
  }
});
