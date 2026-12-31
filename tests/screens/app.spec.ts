/** The app itself, as Cloudflare sends it. These also run against the preview address after every merge. */
import { expect, type Page, test } from "@playwright/test";

const at = (page: Page) => page.locator("output").filter({ hasText: " of " });
const PICTURES = ".pic [data-approach]";
const card = (page: Page, name: string) => page.getByRole("link", { name });

test("the three visuals are on the page, and the first one plays", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("listitem")).toHaveCount(3);
  await expect(card(page, "Shortest route")).toContainText("Dijkstra and A*");
  // Its step goes up by itself
  await expect.poll(async () => Number(await page.locator(".stage [data-step]").getAttribute("data-step")), { timeout: 15_000 }).toBeGreaterThan(1);
  // Each of the others comes onto the stage too, once its name is chosen
  const before = await page.locator(".stage svg").getAttribute("aria-label");
  await card(page, "How birds flock").focus();
  await expect(page.locator(".names .on")).toContainText("How birds flock");
  await expect(page.locator(".stage svg")).not.toHaveAttribute("aria-label", before ?? "");
});

test("the shortest route plays to its end, in the layout of this device", async ({ page }, info) => {
  const wrong: string[] = [];
  page.on("pageerror", (error) => wrong.push(error.message));
  page.on("console", (message) => message.type() === "error" && wrong.push(message.text()));
  await page.goto("/");
  await card(page, "Shortest route").click();
  await expect(page).toHaveURL(/\/watch\/route$/);
  await expect(page).toHaveTitle("Shortest route · PaperPlay");
  await expect(page.locator(PICTURES)).toHaveCount(2);
  // They fly there from the picture of the start page
  const rows = () => page.locator(".pic").evaluateAll((rooms) => new Set(rooms.map((room) => Math.round(room.getBoundingClientRect().top))).size);
  await expect.poll(rows).toBe(info.project.name === "phone" ? 2 : 1);
  expect(await page.evaluate(() => document.fonts.ready.then(() => [...document.fonts].filter(({ status }) => status === "loaded").length))).toBeGreaterThan(0);
  // It starts by itself. This only makes it faster
  for (const speed of ["1×", "2×"]) await page.getByRole("button", { name: `Speed ${speed}` }).click();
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
  await expect(page.locator(PICTURES)).toHaveCount(2);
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
  await expect(page.locator(PICTURES)).toHaveCount(2);
  await context.setOffline(true);
  // Loaded again from the start, as after closing the app
  await page.goto("/");
  await expect(page.getByRole("listitem")).toHaveCount(3);
  await expect(page.locator(".stage > *")).toBeVisible();
  await card(page, "Shortest route").click();
  await expect(page.locator(PICTURES)).toHaveCount(2);
  await page.reload();
  await expect(page.locator(PICTURES)).toHaveCount(2);
  await page.goto("/watch/next-word");
  await expect(page.getByRole("alert")).toContainText("There’s no internet");
  await context.setOffline(false);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(PICTURES)).toHaveCount(2);
});

const RAN = /Ran here in \d+\sms\./;
const again = (page: Page) => page.getByRole("button", { name: "Run it again" });

for (const [id, steps] of [["route", 10], ["next-word", 7], ["birds", 41]] as const) {
  test(`${id} runs again on this device, and plays what it recorded`, async ({ page }) => {
    const wrong: string[] = [];
    page.on("pageerror", (error) => wrong.push(error.message));
    page.on("console", (message) => message.type() === "error" && wrong.push(message.text()));
    const loaded: string[] = [];
    page.on("request", (request) => loaded.push(request.url()));
    await page.goto(`/watch/${id}`);
    await expect(at(page)).toHaveText(new RegExp(`^[2-9] of ${steps}$`), { timeout: 15_000 });
    // The engine is large, so nobody has to load it who doesn't use it
    expect(loaded.filter((address) => /\.wasm|sandbox-/.test(address))).toEqual([]);
    await again(page).click();
    const words = page.locator(".say");
    await expect(words.first()).toContainText("steps recorded");
    await expect(words.first()).toContainText(RAN, { timeout: 15_000 });
    // As many steps as the longest of them has
    const recorded = await words.locator("strong").allTextContents();
    expect(Math.max(...recorded.map(Number))).toBe(steps);
    // Then it plays from the start
    await expect(at(page)).toHaveText(/^[12] of /);
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
    await expect(at(page)).toHaveText(new RegExp(`^[3-9] of ${steps}$`), { timeout: 15_000 });
    expect(loaded.filter((address) => /\.wasm|sandbox-/.test(address)).length).toBeGreaterThan(0);
    // The safety rules in _headers would show here
    expect(wrong).toEqual([]);
  });
}

test("whoever presses anything else while it runs gets the visual back at once", async ({ page }) => {
  await page.goto("/watch/route");
  await again(page).click();
  await expect(page.locator(".say").first()).toContainText("Runs on this device.");
  await page.getByRole("button", { name: "One step forward" }).click();
  await expect(page.locator(".say").first()).toContainText("places checked");
  await expect(page.locator(".pic").first()).toHaveCSS("opacity", "1");
  await page.waitForTimeout(2500);
  await expect(page.locator(".say").first()).toContainText("places checked");
});

test("the sandbox has no way to the internet, even for code that breaks out of its engine", async ({ page, request }) => {
  await page.goto("/watch/route");
  const [asked] = await Promise.all([page.waitForRequest(/\/assets\/sandbox-/), again(page).click()]);
  const rule = (await request.get(asked.url())).headers()["content-security-policy"];
  expect(rule).toBe("default-src 'none'; script-src 'wasm-unsafe-eval'; frame-ancestors 'none'");
  // The page itself may not start such an engine
  expect((await request.get("/")).headers()["content-security-policy"]).not.toContain("wasm");
});

test("without the internet, code runs again only where it ran before", async ({ page, context }) => {
  await page.goto("/watch/route");
  await page.evaluate(() => navigator.serviceWorker.ready.then(({ active }) => active?.state === "activated" || new Promise((done) => active?.addEventListener("statechange", done))));
  await page.reload();
  await expect(page.locator(PICTURES)).toHaveCount(2);
  await context.setOffline(true);
  await again(page).click();
  await expect(page.locator(".say").first()).toContainText("No internet to run it.");
  // The saved one goes on
  await expect(page.locator(".say").first()).toContainText("places checked");
  await context.setOffline(false);
  await again(page).click();
  await expect(page.locator(".say").first()).toContainText(RAN, { timeout: 15_000 });
  await context.setOffline(true);
  await page.reload();
  await again(page).click();
  await expect(page.locator(".say").first()).toContainText(RAN, { timeout: 15_000 });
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
