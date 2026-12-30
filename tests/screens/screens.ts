import type { Page } from "@playwright/test";

/** Every screen, and how to get to it. Add one here on the day it's built, and its pictures are taken too. */
export const screens: { name: string; whole?: boolean; open: (page: Page) => Promise<void> }[] = [
  {
    name: "home",
    open: async (page) => {
      await page.goto("/");
      await page.getByRole("heading", { name: "PaperPlay" }).waitFor();
    },
  },
  ...[["route", 2], ["search", 1], ["memory", 3], ["sorting", 4]].map(([concept, count]) => ({
    name: `visual-${count}-${concept}`,
    open: async (page: Page) => {
      await page.goto(`http://127.0.0.1:4174/visual.html?concept=${concept}&count=${count}`);
      await page.locator(".picture > *").waitFor();
      await page.evaluate(() => document.fonts.ready);
      const slider = page.getByRole("slider", { name: "Step" });
      await slider.fill(String(Math.ceil(Number(await slider.getAttribute("max")) / 2)));
      // Without the frame around the slider, which only shows after a key
      await slider.blur();
    },
  })),
  {
    name: "gallery",
    whole: true,
    open: async (page) => {
      await page.goto("http://127.0.0.1:4174/");
      await page.getByRole("heading", { name: "Gallery" }).waitFor();
      await page.evaluate(() => document.fonts.ready);
      // Every concept in the middle of its steps
      for (const slider of await page.getByRole("slider").all()) await slider.evaluate((input: HTMLInputElement) => {
        input.value = String(Math.ceil(Number(input.max) / 2));
        input.dispatchEvent(new Event("input"));
      });
    },
  },
];
