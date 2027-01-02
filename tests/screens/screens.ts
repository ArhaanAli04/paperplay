import type { Page } from "@playwright/test";
import { costs } from "./costs.ts";
import { ID, MOMENTS, stands, waiting } from "./run.ts";
import { has, MINE } from "./saved.ts";

/** Without the service worker, so that the answers can be made-up ones. */
const alone = (page: Page) => page.addInitScript(() => Object.defineProperty(Navigator.prototype, "serviceWorker", { value: { register: () => Promise.resolve() } }));

/** Every screen, and how to get to it. Add one here on the day it's built, and its pictures are taken too. */
export const screens: { name: string; whole?: boolean; open: (page: Page) => Promise<void> }[] = [
  {
    name: "home",
    open: async (page) => {
      await page.goto("/");
      await page.locator(".card.on .art > *").waitFor();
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
    // Further down, where the small name has taken the place of the large one
    name: "home-down",
    open: async (page) => {
      await page.goto("/");
      await page.locator(".card svg").first().waitFor();
      await page.evaluate(() => window.scrollTo(0, 400));
      await page.waitForTimeout(700);
    },
  },
  {
    // A card on its way to become the visual
    name: "home-opens",
    open: async (page) => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.goto("/");
      await page.locator(".card svg").first().waitFor();
      await page.waitForTimeout(900);
      await page.locator(".card").first().click();
      await page.waitForTimeout(80);
    },
  },
  {
    // Between a phone and a laptop, nothing of the start page is left at the sides
    name: "watch-between",
    open: async (page) => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.setViewportSize({ width: 820, height: 900 });
      await page.goto("/");
      await page.locator(".card svg").first().waitFor();
      await page.locator(".card").first().click();
      await page.waitForTimeout(1500);
    },
  },
  {
    name: "missing",
    open: async (page) => {
      await page.goto("/watch/nothing");
      await page.getByRole("alert").waitFor();
      await page.evaluate(() => document.fonts.ready);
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
  // The agents at work, one after the other, and everything else that this screen can say. With movement and a few seconds in
  ...(["finding", "deciding", "waiting_for_you", "building", "checking", "drawing", "reviewing", "ready", "stopped", "away"] as const).flatMap((stage) =>
    (stage === "checking" ? ["", "-open", "-still"] : [""]).map((kind) => ({
      name: `run-${stage.replaceAll("_", "-")}${kind}`,
      open: async (page: Page) => {
        if (kind !== "-still") await page.emulateMedia({ reducedMotion: "no-preference" });
        await alone(page);
        await stands(page, stage);
        await page.goto(`/run/${ID}`);
        await page.locator("main.working h1").waitFor();
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(stage === "away" ? 5500 : 3600);
        if (kind !== "-open") return;
        await page.getByRole("button", { name: /^Step/ }).click();
        await page.waitForTimeout(700);
      },
    })),
  ),
  // What is behind the button at the top: the log, the code and the facts
  ...(["Log", "Code", "Facts"] as const).map((tab) => ({
    name: `run-${tab.toLowerCase()}`,
    open: async (page: Page) => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await alone(page);
      const [stage, changes] = tab === "Code" ? MOMENTS.changed : MOMENTS.unclear;
      await stands(page, stage, changes);
      await page.goto(`/run/${ID}`);
      await page.getByRole("button", { name: "Log, code and facts" }).click();
      await page.getByRole("button", { name: tab, exact: true }).click();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(1500);
    },
  })),
  // The settings: before a limit is chosen, with paid use on, at the limit, in a low window, and while the server sleeps
  ...([["new", {}], ["on", { paid: true, rupees_a_month: 50 }], ["used-up", { free: 0, rupees: 123.4, paid: true, rupees_a_month: 100 }], ["low", { free: 7, paid: true, rupees_a_month: 50 }], ["away", "away"]] as const).map(([name, said]) => ({
    name: `settings-${name}`,
    open: async (page: Page) => {
      if (name === "low") await page.setViewportSize(page.viewportSize()?.width === 390 ? { width: 390, height: 640 } : { width: 1280, height: 600 });
      await alone(page);
      await costs(page, said);
      await page.goto("/settings");
      await page.locator(name === "away" ? ".message p" : "strong").first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(700);
    },
  })),
  ...Object.entries({ ...MOMENTS, waits: waiting() }).map(([name, [stage, changes]]) => ({
    name: `run-${name}`,
    open: async (page: Page) => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await alone(page);
      await stands(page, stage, changes);
      await page.goto(`/run/${ID}`);
      await page.locator("main.working h1").waitFor();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(3600);
    },
  })),
  {
    name: "home-run",
    open: async (page) => {
      await alone(page);
      await stands(page, "checking");
      await page.goto("/");
      await page.getByText("Step 4 of 6").waitFor();
      await page.locator(".card.on .art > *").waitFor();
      await page.evaluate(() => document.fonts.ready);
    },
  },
  // With the owner's own visuals: a few, many, none, and the sheet with Delete
  ...([["mine", 1, 0], ["many", 6, 0], ["none", 0, 0], ["delete", 1, 1], ["delete-sure", 1, 2]] as const).map(([name, count, presses]) => ({
    name: `home-${name}`,
    whole: name === "many",
    open: async (page: Page) => {
      await alone(page);
      await has(page, MINE.slice(0, count), name !== "none");
      await page.goto("/");
      if (name === "none") await page.getByText("Your visuals will be here.").waitFor();
      else await page.locator(".card.on .art > *").waitFor();
      await page.evaluate(() => document.fonts.ready);
      if (name === "many") {
        // Cards load once they're near
        for (const card of await page.locator(".card").all()) {
          await card.scrollIntoViewIfNeeded();
          await card.locator(".art > *").waitFor();
        }
        await page.evaluate(() => window.scrollTo(0, 0));
      }
      if (presses > 0) await page.locator(".card").first().click({ button: "right" });
      if (presses > 1) await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
      await page.waitForTimeout(500);
    },
  })),
  // The login, what it says to somebody else, and the first start
  ...([["login", 0], ["login-writes", 1], ["login-stranger", 0], ["login-closed", 0], ["first", 0]] as const).map(([name, writes]) => ({
    name,
    open: async (page: Page) => {
      if (writes) await page.emulateMedia({ reducedMotion: "no-preference" });
      await alone(page);
      if (name !== "first") await page.context().clearCookies();
      await page.goto("/nowhere");
      await page.getByText(name === "first" ? "There’s no such page." : "See how").waitFor();
      await page.evaluate(() => localStorage.removeItem("started"));
      const [status, text] = name === "login-stranger" ? [403, "can’t open"] : name === "login-closed" ? [503, "isn’t set up"] : [200, name === "first" ? "Pick an idea" : "See how"];
      if (status !== 200) await page.route("**/api/login", (route) => route.fulfill({ status: 503, json: { problem: "No." } }));
      if (status === 403) await page.route("**/api/session*", (route) => route.fulfill({ status, json: { problem: "No." } }));
      await page.goto(status === 403 ? "/?neon_auth_session_verifier=made-up" : "/");
      if (status === 503) await page.getByRole("button").click();
      await page.getByText(text).waitFor();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(writes ? 1700 : 300);
    },
  })),
  {
    // Who is signed in stands at the end
    name: "home-end",
    open: async (page) => {
      await page.goto("/");
      await page.locator(".card svg").first().waitFor();
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(700);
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
  ...(["papers", "papers-cost", "low"] as const).map((name) => ({
    name: `visual-${name}`,
    open: async (page: Page) => {
      if (name === "low") await page.setViewportSize(page.viewportSize()?.width === 390 ? { width: 390, height: 640 } : { width: 1280, height: 600 });
      if (name === "papers-cost") {
        await alone(page);
        await page.route("**/api/visuals/route", async (route) => {
          const answer = await route.fetch();
          await route.fulfill({ response: answer, json: { ...(await answer.json()), cost: { requests: 11, paid: 2, rupees: 4.79 } } });
        });
      }
      await page.goto(name === "papers-cost" ? "/watch/route" : "http://127.0.0.1:4174/visual.html?concept=route");
      await page.locator(".pic > *").first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      if (name !== "low") await page.getByRole("button", { name: "Papers" }).click();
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

/** What the app doesn't have yet, in the look that it has now. "next screens" in pictures.txt asks for it. */
export const next: typeof screens = [
  ...([["home", "screen=home&at=6"], ["finder", "screen=working-0&at=4.6"], ["checker", "screen=working-3&at=3.4"]] as const).map(([name, query]) => ({
    name: `next-${name}`,
    open: async (page: Page) => {
      await page.goto(`http://127.0.0.1:4174/apple.html?${query}`);
      await page.locator("#app main").waitFor();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(500);
    },
  })),
  {
    name: "next-agents",
    open: async (page: Page) => {
      await page.goto("http://127.0.0.1:4174/apple.html?screen=working-3&at=3.4");
      await page.getByRole("button", { name: "All six agents" }).click();
      await page.waitForTimeout(700);
    },
  },
];
