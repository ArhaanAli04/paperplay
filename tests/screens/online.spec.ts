/**
 * What everybody can see of the app, and what nobody may. These also run at the preview address after every merge, where no
 * test can sign in. So they have to hold before the owner's accounts exist, and after.
 */
import { expect, test } from "@playwright/test";
import { fakeNeon, OWNER } from "../copy/neon.ts";

test.use({ storageState: { cookies: [], origins: [] } });

test("the sign-in shows, and nothing in it breaks the rules for what a page may load", async ({ page }) => {
  const wrong: string[] = [];
  page.on("pageerror", (error) => wrong.push(error.message));
  page.on("console", (message) => message.type() === "error" && wrong.push(message.text()));
  await page.goto("/watch/route");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("PaperPlay");
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  expect(await page.evaluate(() => document.fonts.ready.then(() => [...document.fonts].filter(({ status }) => status === "loaded").length))).toBeGreaterThan(0);
  expect(wrong).toEqual([]);
});

test("without the owner's sign-in, every call is closed, and no visual can be had", async ({ request }) => {
  // The key of a test copy is worth nothing here
  const made = await fakeNeon("https://made-up.example.com/auth");
  const headers = [{}, { Authorization: "Bearer nonsense" }, { Authorization: `Bearer ${await made.token(OWNER)}` }];
  for (const path of ["/api/visuals", "/api/visuals/route", "/api/session", "/api/anything"]) for (const one of headers) expect([401, 503], path).toContain((await request.get(path, { headers: one })).status());
  for (const path of ["/visuals.json", "/visuals/route.json", "/public/visuals.json"]) expect((await request.get(path)).status(), path).toBe(404);
});

test("only the app's own page can start a sign-in", async ({ request, baseURL }) => {
  expect((await request.post("/api/login", { headers: { Origin: "https://evil.example" }, data: {} })).status()).toBe(403);
  const own = await request.post("/api/login", { headers: { Origin: new URL(baseURL ?? "").origin }, data: {} });
  // 503 until the settings are there
  if (own.status() !== 503) expect(await own.json()).toMatchObject({ url: expect.stringMatching(/^(https:\/\/|http:\/\/127\.0\.0\.1:)/) });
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

test("without the internet, the sign-in opens too", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(({ active }) => active?.state === "activated" || new Promise((done) => active?.addEventListener("statechange", done))));
  await context.setOffline(true);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
});
