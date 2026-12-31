/** The app itself, as Cloudflare sends it. These also run against the preview address after every merge. */
import { expect, type Page, test } from "@playwright/test";

const at = (page: Page) => page.locator("output").filter({ hasText: " of " });
const card = (page: Page, name: string) => page.getByRole("link", { name });

test("the three visuals are on the page, each with its picture", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("listitem")).toHaveCount(3);
  for (const picture of await page.locator("li img").all()) await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect(card(page, "Shortest route")).toContainText("Dijkstra and A*");
});

test("the shortest route plays to its end, in the layout of this device", async ({ page }, info) => {
  const wrong: string[] = [];
  page.on("pageerror", (error) => wrong.push(error.message));
  page.on("console", (message) => message.type() === "error" && wrong.push(message.text()));
  await page.goto("/");
  await card(page, "Shortest route").click();
  await expect(page).toHaveURL(/\/watch\/route$/);
  await expect(page).toHaveTitle("Shortest route · PaperPlay");
  await expect(page.locator(`main.visual.${info.project.name === "phone" ? "phone" : "laptop"}`)).toBeVisible();
  await expect(page.locator(".picture [data-approach]")).toHaveCount(2);
  expect(await page.evaluate(() => document.fonts.ready.then(() => [...document.fonts].filter(({ status }) => status === "loaded").length))).toBeGreaterThan(0);
  await page.getByRole("combobox", { name: "Speed" }).selectOption("4");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(at(page)).toHaveText(/^(\d+) of \1$/, { timeout: 20_000 });
  // The security rules in _headers would show here
  expect(wrong).toEqual([]);
});

test("back works, with the link and with the browser", async ({ page }) => {
  await page.goto("/");
  await card(page, "How birds flock").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("How birds flock");
  await page.getByRole("link", { name: "All visuals" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(3);
  await expect(page).toHaveTitle("PaperPlay");
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("How birds flock");
  await page.goBack();
  await expect(page.getByRole("listitem")).toHaveCount(3);
});

test("a visual opens from its own address, and one that isn't there says so", async ({ page }) => {
  await page.goto("/watch/next-word");
  await expect(page.locator(".picture [data-approach]")).toHaveCount(2);
  await page.goto("/watch/nothing");
  await expect(page.getByRole("alert")).toHaveText("There’s no such visual.");
  await page.getByRole("link", { name: "All visuals" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(3);
});

test("a page of the owner shows nothing but that it needs a login, and its calls are closed", async ({ page, request }) => {
  await page.goto("/mine");
  await expect(page.getByText("This page needs a login")).toBeVisible();
  for (const path of ["/api/visuals", "/api/visuals/route"]) expect((await request.get(path)).status()).toBe(401);
  expect((await request.get("/public/visuals/nothing.json")).status()).toBe(404);
});

test("it can be installed: a name, icons of the right size, and a page of its own", async ({ page, request }) => {
  await page.goto("/");
  const address = await page.locator('link[rel="manifest"]').getAttribute("href");
  const manifest: { name: string; display: string; start_url: string; icons: { src: string; sizes: string }[] } = await (await request.get(address ?? "")).json();
  expect(manifest).toMatchObject({ name: "PaperPlay", display: "standalone", start_url: "/" });
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  for (const { src, sizes } of [...manifest.icons, { src: apple ?? "", sizes: "180x180" }]) {
    const size = await page.evaluate(async (icon) => {
      const img = new Image();
      img.src = icon;
      await img.decode();
      return `${img.naturalWidth}x${img.naturalHeight}`;
    }, src);
    expect(size, src).toBe(sizes);
  }
});

test("without the internet, the app opens, and so does every visual that was opened before", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(({ active }) => active?.state === "activated" || new Promise((done) => active?.addEventListener("statechange", done))));
  await card(page, "Shortest route").click();
  await expect(page.locator(".picture [data-approach]")).toHaveCount(2);
  await context.setOffline(true);
  // Loaded again from the start, as after closing the app
  await page.goto("/");
  await expect(page.getByRole("listitem")).toHaveCount(3);
  for (const picture of await page.locator("li img").all()) await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await card(page, "Shortest route").click();
  await expect(page.locator(".picture [data-approach]")).toHaveCount(2);
  await page.reload();
  await expect(page.locator(".picture [data-approach]")).toHaveCount(2);
  await page.goto("/watch/next-word");
  await expect(page.getByRole("alert")).toContainText("There’s no internet");
  await context.setOffline(false);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".picture [data-approach]")).toHaveCount(2);
});

for (const [what, answer] of [["a server that has a problem", { status: 500, body: "" }], ["a broken file", { status: 200, body: "{" }]] as const) {
  test(`${what} gives a plain message and another try`, async ({ browser }) => {
    // Without the service worker, so that the answer can be a made-up one
    const page = await browser.newPage({ serviceWorkers: "block" });
    await page.route("**/public/visuals.json", (route) => route.fulfill(answer), { times: 1 });
    await page.goto(test.info().project.use.baseURL ?? "");
    await expect(page.getByRole("alert")).toContainText("couldn’t be opened");
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("listitem")).toHaveCount(3);
    await page.close();
  });
}
