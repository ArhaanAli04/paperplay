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
  const step = page.locator(".card.on .art [data-step]");
  const before = await step.getAttribute("data-step");
  await expect(step).not.toHaveAttribute("data-step", before ?? "", { timeout: 15_000 });
  // Another one plays once it's chosen, and then the first one stops
  await card(page, "How birds flock").focus();
  await expect(page.locator(".card.on")).toHaveCount(1);
  await expect(page.locator(".card.on")).toContainText("How birds flock");
  await expect(page.locator(".card.on .art [data-step]")).toHaveAttribute("data-step", /^[1-9]\d*$/);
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

/** What a finger does. Playwright can only tap. */
const drag = (page: Page, on: string, far: number, steps = 12) =>
  page.locator(on).first().evaluate(
    async (element, [way = 0, many = 1]) => {
      const { x, y, width } = element.getBoundingClientRect();
      const send = (type: string, down: number) => element.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: "touch", bubbles: true, clientX: x + width / 2, clientY: y + 20 + down }));
      send("pointerdown", 0);
      for (let i = 1; i <= many; i++) {
        send("pointermove", (way * i) / many);
        await new Promise((done) => setTimeout(done, 16));
      }
      // It rests a moment, so that it isn't a fast pull
      await new Promise((done) => setTimeout(done, 120));
      send("pointermove", way);
      send("pointerup", way);
    },
    [far, steps],
  );

test("a visual closes when it's pulled down, and the start page is where it was", async ({ page }) => {
  await page.goto("/");
  await card(page, "How birds flock").scrollIntoViewIfNeeded();
  const scrolled = await page.evaluate(() => window.scrollY);
  await card(page, "How birds flock").click();
  await expect(page.locator(PICTURES)).toHaveCount(2);
  // A little isn't enough: it springs back
  await drag(page, ".panels", 60);
  await expect.poll(() => page.locator("main.visual").evaluate((main) => getComputedStyle(main).transform)).toBe("none");
  await expect(page).toHaveURL(/birds$/);
  await drag(page, ".panels", 260);
  await expect(page.getByRole("listitem")).toHaveCount(3);
  await expect(page.locator(".card.on")).toContainText("How birds flock");
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - scrolled)).toBeLessThan(2);
  // Nothing of the way is left over
  await expect(page.locator(".layer > *")).toHaveCount(0);
});

test("in a low window, a finger scrolls the visual instead of closing it", async ({ page }) => {
  await page.goto("/watch/birds");
  await expect(page.locator(PICTURES)).toHaveCount(2);
  await expect(page.locator("main.visual")).not.toHaveAttribute("data-scrolls");
  await page.setViewportSize({ width: 390, height: 440 });
  await expect(page.locator("main.visual")).toHaveAttribute("data-scrolls");
  expect(await page.locator(".panels").evaluate((panels) => getComputedStyle(panels).touchAction)).toBe("auto");
  await drag(page, ".panels", 260);
  await expect(page).toHaveURL(/birds$/);
  await expect(page.locator(PICTURES)).toHaveCount(2);
});

test("the papers close when they're pulled down, and the visual goes on", async ({ page }) => {
  await page.goto("/watch/birds");
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await page.getByRole("button", { name: "Papers" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  // Behind the glass, nothing moves
  const step = await at(page).textContent();
  await page.waitForTimeout(700);
  await expect(at(page)).toHaveText(step ?? "");
  await drag(page, ".sheet", 220);
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect(at(page)).not.toHaveText(step ?? "");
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
  await expect(page.locator(".card.on .art > *")).toBeVisible();
  await card(page, "Shortest route").click();
  await expect(page.locator(PICTURES)).toHaveCount(2);
  await page.reload();
  await expect(page.locator(PICTURES)).toHaveCount(2);
  // One that this device has never seen, not even on its card
  await page.evaluate(() => caches.open("visuals").then((kept) => kept.delete("/public/visuals/next-word.json")));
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
