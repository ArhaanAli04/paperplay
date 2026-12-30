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
