import type { Page } from "@playwright/test";

/** Every screen, and how to get to it. Add one here on the day it's built, and its pictures are taken too. */
export const screens: { name: string; whole?: boolean; open: (page: Page) => Promise<void> }[] = [
  {
    name: "home",
    open: async (page) => {
      await page.goto("/");
      await page.locator("li img").last().waitFor();
      await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((img) => img.decode())]));
    },
  },
  {
    name: "watch-route",
    open: async (page) => {
      await page.goto("/watch/route");
      await page.locator(".picture > *").waitFor();
      await page.evaluate(() => document.fonts.ready);
    },
  },
  {
    name: "needs-login",
    open: async (page) => {
      await page.goto("/mine");
      await page.getByRole("link", { name: "See the visuals" }).waitFor();
      await page.evaluate(() => document.fonts.ready);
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
  // Three looks to choose from, on the Design day
  ...["figure", "night", "halves"].flatMap((look) => [["home", 1], ["watch", 5], ["watch", 10]].map(([page, at]) => ({
    name: `look-${look}-${page}-${at}`,
    open: async (browser: Page) => {
      await browser.goto(`http://127.0.0.1:4174/looks.html?look=${look}&page=${page}&at=${at}`);
      await browser.locator("main svg [data-part]").first().waitFor();
      await browser.evaluate(() => document.fonts.ready);
    },
  }))),
  ...["wide", "book"].flatMap((letters) => [["home", 1], ["watch", 5], ["watch", 10]].map(([page, at]) => ({
    name: `look-night-${letters}-${page}-${at}`,
    open: async (browser: Page) => {
      await browser.goto(`http://127.0.0.1:4174/looks.html?look=night&letters=${letters}&page=${page}&at=${at}`);
      await browser.locator("main svg [data-part]").first().waitFor();
      await browser.evaluate(() => document.fonts.ready);
    },
  }))),
  ...["Figure", "Night", "Two sides"].map((look) => ({
    name: `look-try-${look.toLowerCase().replace(" ", "-")}`,
    open: async (page: Page) => {
      page.on("pageerror", (error) => {
        throw error;
      });
      await page.goto("http://127.0.0.1:4174/looks.html");
      await page.getByRole("button", { name: look, exact: true }).click();
      await page.locator(".first, .now, .split").first().click();
      await page.getByRole("button", { name: /Pause|Play/ }).waitFor();
      await page.waitForTimeout(400);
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
