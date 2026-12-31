import type { Page } from "@playwright/test";

/** Every screen, and how to get to it. Add one here on the day it's built, and its pictures are taken too. */
export const screens: { name: string; whole?: boolean; open: (page: Page) => Promise<void> }[] = [
  {
    name: "home",
    open: async (page) => {
      await page.goto("/");
      await page.locator(".stage > *").waitFor();
      await page.evaluate(() => document.fonts.ready);
    },
  },
  {
    name: "watch-route",
    open: async (page) => {
      await page.goto("/watch/route");
      await page.locator(".pic > *").first().waitFor();
      await page.evaluate(() => document.fonts.ready);
    },
  },
  {
    // In the middle of one visual turning into the next
    name: "home-dust",
    open: async (page) => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.goto("/");
      await page.locator(".stage svg").waitFor();
      await page.waitForTimeout(1500);
      await page.locator("li a").nth(2).focus();
      await page.waitForTimeout(650);
    },
  },
  {
    name: "watch-found",
    open: async (page) => {
      await page.goto("/watch/next-word");
      await page.locator(".pic > *").first().waitFor();
      const slider = page.getByRole("slider", { name: "Step" });
      await slider.fill((await slider.getAttribute("max")) ?? "1");
      await slider.blur();
      await page.evaluate(() => document.fonts.ready);
      // The light turns from orange to blue
      await page.waitForTimeout(1000);
    },
  },
  // The pictures turn into the code behind them, and then it has run
  ...([["route", "Runs"], ["birds", "Runs"], ["route", "Ran"], ["next-word", "Ran"], ["birds", "Ran"]] as const).map(([concept, words]) => ({
    name: `watch-${concept}-${words.toLowerCase()}`,
    open: async (page: Page) => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.goto(`/watch/${concept}`);
      await page.locator(".pic > *").first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(1500);
      await page.getByRole("button", { name: "Run it again" }).click();
      await page.getByText(words === "Runs" ? "Runs on this device." : "Ran here in").first().waitFor();
      await page.waitForTimeout(words === "Ran" ? 600 : 850);
    },
  })),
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
      await page.locator(".pic > *").first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      const slider = page.getByRole("slider", { name: "Step" });
      await slider.fill(String(Math.ceil(Number(await slider.getAttribute("max")) / 2)));
      // Without the frame around the slider, which only shows after a key
      await slider.blur();
    },
  })),
  // The papers, and a low window, such as a page inside another app
  ...(["papers", "low"] as const).map((name) => ({
    name: `visual-${name}`,
    open: async (page: Page) => {
      if (name === "low") await page.setViewportSize(page.viewportSize()?.width === 390 ? { width: 390, height: 640 } : { width: 1280, height: 600 });
      await page.goto("http://127.0.0.1:4174/visual.html?concept=route");
      await page.locator(".pic > *").first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      if (name === "papers") await page.getByRole("button", { name: "Papers" }).click();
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

/**
 * The design of the whole app, also of the screens whose code comes later. Their pictures are taken only when the ask in
 * .github/ask/pictures.txt has the word "design" in it.
 */
export const design: typeof screens = [
  // Every screen as it was designed. The numbers are its place in the list and the second.
  ...([["login", 0, 3.1], ["first", 1, 5], ["home", 2, 9], ["typing", 3, 2], ["finder", 4, 4.6], ["decider", 4, 10.6], ["check", 5, 2], ["builders", 6, 4.8], ["checker", 6, 10.3], ["artist", 6, 15.6], ["reviewer", 6, 20.4], ["reviewer-laptop", 6, 22], ["birds", 1, 12.5], ["sorting", 1, 19.5], ["two", 7, 5], ["two-found", 7, 12], ["three", 8, 6], ["four", 9, 6], ["one", 10, 3], ["example", 11, 2], ["cannot", 12, 4]] as const).map(([name, screen, at]) => ({
    name: `night-${name}`,
    open: async (page: Page) => {
      page.on("pageerror", (error) => {
        throw error;
      });
      await page.goto(`http://127.0.0.1:4174/night.html?screen=${screen}&at=${at}`);
      await page.locator("#app main").waitFor();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
    },
  })),
  // The way through it, as somebody taps it
  ...(["check", "visual", "example"] as const).map((end) => ({
    name: `night-walk-${end}`,
    open: async (page: Page) => {
      page.on("pageerror", (error) => {
        throw error;
      });
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.clock.install();
      await page.goto("http://127.0.0.1:4174/night.html");
      await page.getByRole("button", { name: "Continue with Google" }).click();
      await page.clock.runFor(2000);
      await page.getByRole("button", { name: "Type a concept" }).click();
      await page.getByRole("textbox").pressSequentially("Shortest route");
      await page.getByRole("textbox").press("Enter");
      await page.clock.runFor(13_500);
      await page.getByRole("button", { name: "From both ends" }).click();
      if (end === "check") return;
      await page.getByRole("button", { name: "Compare three" }).click();
      await page.clock.runFor(26_000);
      await page.getByRole("button", { name: "Try yours" }).click();
      await page.getByText("Drag K or L").waitFor();
      if (end === "visual") {
        await page.getByRole("button", { name: "Play it" }).click();
        await page.clock.runFor(4000);
        return;
      }
      const ring = await page.locator(".handle").nth(1).boundingBox();
      if (!ring) throw new Error("There is nothing to drag.");
      await page.mouse.move(ring.x + ring.width / 2, ring.y + ring.height / 2);
      await page.mouse.down();
      await page.mouse.move(ring.x - 20, ring.y + 90, { steps: 8 });
      await page.mouse.up();
    },
  })),
  // The same in a low window, such as a page inside another app
  ...([["home", 2, 9], ["finder", 4, 4.6], ["check", 5, 2], ["two", 7, 5], ["four", 9, 6], ["papers", 8, 6]] as const).map(([name, screen, at]) => ({
    name: `night-low-${name}`,
    open: async (page: Page) => {
      await page.setViewportSize(page.viewportSize()?.width === 390 ? { width: 390, height: 664 } : { width: 1280, height: 620 });
      await page.goto(`http://127.0.0.1:4174/night.html?screen=${screen}&at=${at}`);
      await page.locator("#app main").waitFor();
      await page.evaluate(() => document.fonts.ready);
      if (name === "papers") await page.getByRole("button", { name: "Papers" }).click();
      await page.waitForTimeout(400);
    },
  })),
];

/** Two looks to choose between. Only while the choice is open. */
const two = (name: string, query: string, then?: (page: Page) => Promise<void>): (typeof screens)[number] => ({
  name: `apple-${name}`,
  open: async (page: Page) => {
    page.on("pageerror", (error) => {
      throw error;
    });
    await page.goto(`http://127.0.0.1:4174/apple.html?${query}`);
    await page.locator("#app main").waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    await then?.(page);
  },
});
export const looks: typeof screens = [
  two("home", "screen=home&at=6"),
  two("home-now", "screen=home&at=6&look=now"),
  two("home-down", "screen=home&at=1", async (page) => {
    await page.locator(".feed").evaluate((feed) => feed.scrollBy(0, 560));
    await page.waitForTimeout(400);
  }),
  two("route", "screen=watch&at=5"),
  two("route-now", "screen=watch&at=5&look=now"),
  two("route-found", "screen=watch&at=14"),
  two("route-round", "screen=watch&at=5&digits=round"),
  two("birds", "screen=watch-birds&at=9"),
  two("word", "screen=watch-word&at=3"),
  two("sorting", "screen=watch-sorting&at=6"),
  two("three", "screen=watch&at=6&ids=dijkstra,a-star,both"),
  two("papers", "screen=watch&at=5", (page) => page.getByRole("button", { name: "Papers" }).click()),
  two("papers-now", "screen=watch&at=5&look=now", (page) => page.getByRole("button", { name: "Papers" }).click()),
  two("finder", "screen=working-0&at=4.6"),
  two("finder-now", "screen=working-0&at=4.6&look=now"),
  two("checker", "screen=working-3&at=3.4"),
  two("list", "screen=working-3&at=3.4", (page) => page.getByRole("button", { name: "All six agents" }).click()),
  two("run", "screen=watch", async (page) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Run it again" }).click();
    await page.waitForTimeout(1500);
  }),
  two("grows", "screen=home", async (page) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.locator(".card").first().click();
    await page.waitForTimeout(90);
  }),
  two("pulled", "screen=home", async (page) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.locator(".card").first().click();
    await page.waitForTimeout(1500);
    await page.mouse.move(200, 200);
    await page.mouse.down();
    await page.mouse.move(204, 480, { steps: 12 });
  }),
  two("back", "screen=watch-birds", async (page) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.mouse.move(200, 200);
    await page.mouse.down();
    await page.mouse.move(204, 520, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(1200);
  }),
  // The whole way: the bar starts the agents, they end in the visual, and a switch goes on at the same step
  two("walk", "", async (page) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.clock.install();
    await page.reload();
    await page.getByRole("button", { name: "Type a concept" }).click();
    await page.clock.runFor(37_500);
    await page.getByRole("button", { name: "Again" }).or(page.getByRole("button", { name: "Pause" })).waitFor();
    await page.clock.runFor(4000);
    await page.getByRole("button", { name: "Now", exact: true }).click();
    await page.clock.runFor(1200);
  }),
  two("walk-now", "look=now", async (page) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.clock.install();
    await page.reload();
    await page.getByRole("button", { name: "Type a concept" }).click();
    await page.clock.runFor(12_600);
    await page.getByRole("button", { name: "Apple-like" }).click();
    await page.clock.runFor(2600);
  }),
  two("run-now", "screen=watch-birds&look=now", async (page) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.getByRole("button", { name: "Run it again" }).click();
    await page.waitForTimeout(1500);
  }),
  // As small as it gets inside the Claude app
  two("low", "screen=watch&at=5", async (page) => {
    await page.setViewportSize(page.viewportSize()?.width === 390 ? { width: 375, height: 600 } : { width: 1280, height: 600 });
    await page.waitForTimeout(300);
  }),
];
