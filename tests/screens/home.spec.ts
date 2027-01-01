import { expect, type Page, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("shows the app's name", async ({ page }) => {
  await expect(page).toHaveTitle("PaperPlay");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("PaperPlay");
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport({ ratio: 1 });
});

test("fits the screen without scrolling sideways", async ({ page }) => {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(extra).toBe(0);
});

/** How clearly two colours differ, as WCAG defines it: 4.5 for words to read, 3 for large ones and signs. */
const contrasts = (page: Page, all: string[]) =>
  page.evaluate((selectors) => {
    const canvas = document.createElement("canvas").getContext("2d");
    if (!canvas) throw new Error("no canvas");
    const brightness = (colour: string) => {
      canvas.fillStyle = colour;
      canvas.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0] = [...canvas.getImageData(0, 0, 1, 1).data].map((value) => {
        const part = value / 255;
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    return selectors.map((selector) => {
      const found = document.querySelector(selector);
      if (!found) throw new Error(`there is no ${selector}`);
      const ground = brightness(getComputedStyle(found.closest(".card") ?? document.documentElement).backgroundColor);
      return { selector, ground, contrast: (brightness(getComputedStyle(found).color) + 0.05) / (ground + 0.05) };
    });
  }, all);

test("is dark for everybody, and easy to read", async ({ page }) => {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.locator(".card.on svg").waitFor();
    for (const { selector, ground, contrast } of await contrasts(page, ["h1", ".card b", ".card .ways"])) {
      expect(ground).toBeLessThan(0.012);
      expect(contrast, selector).toBeGreaterThan(6.5);
    }
  }
});

test("with less motion, the picture stands still at its last step", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  const picture = page.locator(".card.on .art [data-step]");
  await expect(picture).toBeVisible();
  const step = await picture.getAttribute("data-step");
  expect(Number(step)).toBeGreaterThan(1);
  await page.waitForTimeout(2500);
  await expect(picture).toHaveAttribute("data-step", step ?? "");
});

test("the letters are Apple's own on Apple's devices, and Inter anywhere else, never those of Windows", async ({ page }) => {
  await page.goto("/");
  await page.locator(".card.on svg").waitFor();
  const letters = await page.locator("h1, .card b, .card .ways").evaluateAll((all) => all.map((one) => getComputedStyle(one).fontFamily));
  for (const one of letters) expect(one).toMatch(/^-apple-system, BlinkMacSystemFont, Inter, sans-serif$/);
  await page.goto("/watch/route");
  await page.locator(".say strong").first().waitFor();
  expect(await page.locator(".say strong").first().evaluate((one) => getComputedStyle(one).fontFamily)).toMatch(/^ui-rounded, -apple-system, BlinkMacSystemFont, Inter, sans-serif$/);
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('600 20px "Inter"'))).toBe(true);
});
