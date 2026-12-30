import { expect, test } from "@playwright/test";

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

test("has its own colours in light and dark, both easy to read", async ({ page }) => {
  const look = async (colorScheme: "light" | "dark") => {
    await page.emulateMedia({ colorScheme });
    return page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      const canvas = document.createElement("canvas").getContext("2d");
      if (!canvas) throw new Error("no canvas");
      // Relative luminance, as WCAG defines it
      const brightness = (colour: string) => {
        canvas.fillStyle = colour;
        canvas.fillRect(0, 0, 1, 1);
        const [r = 0, g = 0, b = 0] = [...canvas.getImageData(0, 0, 1, 1).data].map((value) => {
          const part = value / 255;
          return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const ground = brightness(style.backgroundColor);
      const ink = brightness(style.color);
      return { ground, contrast: (Math.max(ground, ink) + 0.05) / (Math.min(ground, ink) + 0.05) };
    });
  };
  const light = await look("light");
  const dark = await look("dark");
  expect(light.ground).toBeGreaterThan(0.8);
  expect(dark.ground).toBeLessThan(0.1);
  expect(light.contrast).toBeGreaterThan(7);
  expect(dark.contrast).toBeGreaterThan(7);
});
