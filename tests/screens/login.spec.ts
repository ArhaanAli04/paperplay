/** Who gets in, seen from the screen. The servers themselves are asked in worker/src, agents/tests and scripts/test-copy.sh. */
import { expect, type Page, test } from "@playwright/test";
import { OWNER, STRANGER } from "../copy/neon.ts";

// Nobody is signed in here
test.use({ storageState: { cookies: [], origins: [] } });

const button = (page: Page) => page.getByRole("button", { name: "Continue with Google" });
const cards = (page: Page) => page.getByRole("listitem");
async function signIn(page: Page, who = OWNER) {
  await button(page).click();
  await page.getByRole("link", { name: who }).click();
}

test("every address shows only the sign-in: one sentence in the middle, and one white button near the thumb", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => asked.push(new URL(request.url()).pathname));
  for (const path of ["/watch/route", "/nowhere", "/"]) {
    await page.goto(path);
    await expect(page.getByText("See how any idea works.")).toBeVisible();
    await expect(page.getByRole("button")).toHaveCount(1);
    await expect(page.getByRole("link")).toHaveCount(0);
  }
  expect(asked.filter((path) => path.startsWith("/api/") || path.startsWith("/visuals"))).toEqual([]);
  const high = page.viewportSize()?.height ?? 0;
  const [words, press] = [await page.locator("output").boundingBox(), await button(page).boundingBox()];
  expect(words?.y).toBeGreaterThan(high * 0.35);
  expect(words?.y).toBeLessThan(high * 0.68);
  expect(press?.y).toBeGreaterThan(high * 0.78);
  expect(press?.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight])).toEqual([0, 0]);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("opacity", "1", { timeout: 10_000 });
});

test("the owner gets in, sees the first start once, and then the visuals", async ({ page }) => {
  await page.goto("/");
  await signIn(page);
  await expect(page.getByText("Pick an idea, and watch how it works.")).toBeVisible();
  await expect(page).toHaveURL(/:4173\/$/);
  await page.getByRole("button", { name: "Start" }).click();
  await expect(cards(page)).toHaveCount(3);
  await expect(page.getByText(OWNER)).toBeVisible();
  await page.reload();
  await expect(cards(page)).toHaveCount(3);
});

test("whoever came for one visual gets it after signing in", async ({ page }) => {
  await page.goto("/watch/birds");
  await signIn(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("How birds flock");
  await expect(page).toHaveURL(/\/watch\/birds$/);
});

test("somebody else isn't let in, and can take another account", async ({ page }) => {
  await page.goto("/");
  await signIn(page, STRANGER);
  await expect(page.getByText("This account can’t open PaperPlay.")).toBeVisible();
  await expect(page).toHaveURL(/:4173\/$/);
  expect((await page.request.get("/api/session")).status()).toBe(401);
  await page.getByRole("button", { name: "Use another account" }).click();
  await page.getByRole("link", { name: OWNER }).click();
  await expect(page.getByRole("button", { name: "Start" })).toBeVisible();
});

test("after signing out, nothing is left on the device, and going back shows nothing", async ({ page, context }) => {
  await page.goto("/watch/route");
  await signIn(page);
  await expect(page.locator(".pic [data-approach]")).toHaveCount(2);
  await page.getByRole("link", { name: "All visuals" }).click();
  await page.getByRole("button", { name: "Start" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(button(page)).toBeVisible();
  await page.goBack();
  await expect(button(page)).toBeVisible();
  await expect.poll(() => page.evaluate(async () => [await caches.has("visuals"), localStorage.length])).toEqual([false, 0]);
  await expect.poll(() => context.cookies()).toEqual([]);
});

test("a sign-in that was ended somewhere else ends here too", async ({ page, context }) => {
  await page.goto("/watch/route");
  await signIn(page);
  await expect(page.locator(".pic [data-approach]")).toHaveCount(2);
  await context.clearCookies();
  await page.reload();
  await expect(button(page)).toBeVisible();
});

test("the token is renewed quietly before its 15 minutes are over", async ({ page }) => {
  await page.clock.install();
  await page.goto("/watch/route");
  await signIn(page);
  await expect(page.locator(".pic [data-approach]")).toHaveCount(2);
  const asked: string[] = [];
  page.on("request", (request) => request.url().includes("/api/") && asked.push(new URL(request.url()).pathname));
  const open = async (name: string) => {
    await page.getByRole("link", { name: "All visuals" }).click();
    const start = page.getByRole("button", { name: "Start" });
    await start.or(cards(page).first()).waitFor();
    if (await start.isVisible()) await start.click();
    await page.getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  };
  await open("How birds flock");
  expect(asked.filter((path) => path === "/api/session")).toEqual([]);
  await page.clock.fastForward("14:30");
  await open("Shortest route");
  await expect.poll(() => asked.filter((path) => path === "/api/session").length).toBe(1);
  await expect(page.locator(".pic [data-approach]")).toHaveCount(2);
});

test("without the internet, the sign-in says so, and works again with it", async ({ page, context }) => {
  await page.goto("/");
  await context.setOffline(true);
  await button(page).click();
  await expect(page.getByText("There’s no internet.")).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("link", { name: OWNER })).toBeVisible();
});

test("with less motion, the name is there at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("opacity", "1", { timeout: 300 });
});
