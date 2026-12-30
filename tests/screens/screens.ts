import type { Page } from "@playwright/test";

/** Every screen, and how to get to it. Add one here on the day it's built, and its pictures are taken too. */
export const screens: { name: string; open: (page: Page) => Promise<void> }[] = [
  {
    name: "home",
    open: async (page) => {
      await page.goto("/");
      await page.getByRole("heading", { name: "PaperPlay" }).waitFor();
    },
  },
];
