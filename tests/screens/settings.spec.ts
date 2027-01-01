/** The Settings screen, and what a run says about money. */
import { expect, test } from "@playwright/test";
import { costs } from "./costs.ts";
import { ID, stands, waiting } from "./run.ts";

// Otherwise a made-up answer could come from the service worker instead
test.use({ serviceWorkers: "block", timezoneId: "Asia/Kolkata" });

test("it opens from the start page, and shows both numbers", async ({ page }) => {
  const wrong: string[] = [];
  page.on("pageerror", (error) => wrong.push(error.message));
  page.on("console", (message) => message.type() === "error" && wrong.push(message.text()));
  await page.goto("/");
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page).toHaveTitle("Settings · PaperPlay");
  await expect(page.getByRole("heading")).toHaveText(["Settings", "Free models", "Claude Haiku"]);
  await expect(page.locator("strong")).toHaveText(["31", "₹4.79"]);
  await expect(page.locator(".grains .left")).toHaveCount(31);
  await expect(page.locator(".grains u")).toHaveCount(45);
  await expect(page.locator("em").first()).toHaveText(/^All 45 are back at 5:30\sAM\.$/);
  // A page to read and to choose: its numbers lead, and don't fill it
  for (const number of await page.locator("strong").all()) expect((await number.boundingBox())?.height).toBeLessThan(60);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
  await page.getByRole("link", { name: "All visuals" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("PaperPlay");
  expect(wrong).toEqual([]);
});

test("paid use needs a limit first, and the switch turns only once the server has it", async ({ page }) => {
  const server = await costs(page);
  await page.goto("/settings");
  const paid = page.getByRole("switch", { name: "Paid use" });
  const limit = page.getByRole("status", { name: "Monthly limit" });
  await expect(paid).toHaveAttribute("aria-checked", "false");
  await expect(paid).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByText("Choose a limit first")).toBeVisible();
  await expect(limit).toHaveText("None");
  // A test would wait until it can be pressed, and a person may press it anyway
  await paid.click({ force: true });
  expect(server.now().paid).toBe(false);

  for (const _ of [1, 2, 3]) await page.getByRole("button", { name: "Raise the limit" }).click();
  await expect(limit).toHaveText("₹50");
  await page.getByRole("button", { name: "Lower the limit" }).click();
  await expect(limit).toHaveText("₹25");
  await expect.poll(() => server.now().rupees_a_month).toBe(25);
  expect(server.now().paid).toBe(false);

  await paid.click();
  await expect(paid).toHaveAttribute("aria-checked", "true");
  expect(server.now()).toMatchObject({ paid: true, rupees_a_month: 25 });
  await expect(page.getByText("₹20.21 left of your ₹25.")).toBeVisible();
  // With the keyboard too
  await paid.focus();
  await page.keyboard.press("Space");
  await expect(paid).toHaveAttribute("aria-checked", "false");
  expect(server.now().paid).toBe(false);
  await expect(page.getByText("Paid use is off, so it can’t cost anything.")).toBeVisible();

  // The server can't be reached: it stays as it was, and the change goes out once it's back
  await costs(page, "away");
  await paid.click();
  await expect(page.getByText("Waking up. About a minute.")).toBeVisible();
  await expect(paid).toHaveAttribute("aria-checked", "false");
  await costs(page, { rupees_a_month: 25 });
  await expect(paid).toHaveAttribute("aria-checked", "true", { timeout: 10_000 });
});

test("while the server wakes up, the screen says so", async ({ page }) => {
  await costs(page, "away");
  await page.goto("/settings");
  await expect(page.locator("output.message")).toHaveText("Waking up. About a minute.");
  await costs(page, { free: 0, rupees: 50.2, rupees_a_month: 50, paid: true });
  await expect(page.locator("strong")).toHaveText(["0", "₹50.20"], { timeout: 10_000 });
  await expect(page.getByText("Your limit is reached. It can help again next month.")).toBeVisible();
});

test("a run without free requests waits, leads to the settings, and can be cancelled", async ({ page }) => {
  const [stage, changes] = waiting();
  await stands(page, stage, changes);
  await costs(page, { free: 0 });
  await page.goto("/");
  await expect(page.locator(".dock")).toContainText("Shortest routeWaiting");
  await page.locator(".dock button").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Waiting");
  await expect(page.locator(".count")).toHaveText(/^\d+(hours|minutes?) to go$/);
  await expect(page.locator("em")).toHaveText(/^Today’s free requests are used up\. Open this again after 5:30\sAM\.$/);
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.locator("strong").first()).toHaveText("0");
  await page.goto(`/run/${ID}`);
  await page.getByRole("button", { name: "Cancel" }).click();
  const cancelled = page.waitForRequest(/\/cancel$/);
  await page.getByRole("button", { name: "Yes, cancel it" }).click();
  await cancelled;
});

test("a finished run says if Haiku helped, and what it cost", async ({ page }) => {
  await stands(page, "ready", { cost: { requests: 11, paid: 2, rupees: 4.79 } });
  await page.goto(`/run/${ID}`);
  await expect(page.getByText("Claude Haiku helped. ₹4.79")).toBeVisible();
  await stands(page, "ready", { cost: { requests: 9, paid: 0, rupees: 0 } });
  await page.reload();
  await expect(page.getByText("Free models only. ₹0")).toBeVisible();
});

test("a visual says it with its papers", async ({ page }) => {
  await page.route("**/api/visuals/route", async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, json: { ...(await answer.json()), cost: { requests: 11, paid: 2, rupees: 4.79 } } });
  });
  await page.goto("/watch/route");
  await page.getByRole("button", { name: "Papers" }).click();
  await expect(page.getByText("Claude Haiku helped. ₹4.79")).toBeVisible();
  // One that was made before anybody counted says nothing
  await page.goto("/watch/next-word");
  await page.getByRole("button", { name: "Papers" }).click();
  await expect(page.locator(".sheet li").first()).toBeVisible();
  await expect(page.locator(".sheet .cost")).toHaveCount(0);
});
