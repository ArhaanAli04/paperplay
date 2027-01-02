/** A run as its owner sees it: start it, follow it, leave it and come back, cancel it. */
import { expect, test } from "@playwright/test";
import { NO_PICTURE, UNCLEAR } from "../copy/agents.ts";
import { ID, MOMENTS, stands } from "./run.ts";

// Otherwise a made-up answer could come from the service worker instead
test.use({ serviceWorkers: "block" });
const heading = { level: 1 } as const;

test("a run goes from the start page to the finished visual", async ({ page }) => {
  const wrong: string[] = [];
  page.on("pageerror", (error) => wrong.push(error.message));
  page.on("console", (message) => message.type() === "error" && wrong.push(message.text()));
  await page.goto("/");
  await page.getByRole("button", { name: "Watch the agents work" }).click();
  await expect(page).toHaveURL(/\/run\/[0-9a-f-]{36}$/);
  await expect(page).toHaveTitle("Shortest route · PaperPlay");
  await expect(page.getByRole("heading", heading)).toHaveText("Finder");
  await expect(page.locator("strong")).toHaveText("2");
  // The number leads, and leaves the room to the picture
  expect((await page.locator("strong").boundingBox())?.height).toBeLessThan(60);
  await expect(page.getByRole("heading", heading)).toHaveText("Done", { timeout: 25_000 });
  await page.getByRole("link", { name: "Watch it" }).click();
  await expect(page).toHaveURL(/\/watch\/route$/);
  await expect(page.locator(".pic [data-approach]")).toHaveCount(2);
  // The start page doesn't bring it up again
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Watch the agents work" })).toBeVisible();
  // The security rules in _headers would show here
  expect(wrong).toEqual([]);
});

test("it goes on while nobody looks, and the start page says how far it is", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Watch the agents work" }).click();
  await expect(page.getByRole("heading", heading)).toHaveText("Finder");
  const address = page.url();
  await page.getByRole("link", { name: "Close" }).click();
  await expect(page.locator(".dock")).toContainText(/Shortest routeStep [1-6] of 6/);
  // As if the app was closed, and opened again later
  await page.goto("about:blank");
  await page.waitForTimeout(9000);
  await page.goto("/");
  await expect(page.locator(".dock")).toContainText("Ready");
  await page.locator(".dock button").click();
  await expect(page).toHaveURL(address);
  await expect(page.getByRole("heading", heading)).toHaveText("Done");
});

test("each approach has its own place and its try, and a wrong one comes back", async ({ page }) => {
  const each = page.getByRole("list", { name: "The approaches" }).getByRole("listitem");
  await stands(page, "checking");
  await page.goto(`/run/${ID}`);
  await expect(each).toHaveText(["A*First try failed", "DijkstraRight"]);
  await expect(page.locator("em")).toHaveText("A* broke a rule: “No other route is shorter.”");
  await stands(page, ...MOMENTS.second);
  await expect(each).toHaveText(["A*Second try", "DijkstraRight"], { timeout: 10_000 });
  await expect(page.getByRole("heading", heading)).toHaveText("Builders");
});

test("four approaches fit side by side, and nothing lies over anything", async ({ page }) => {
  for (const [stage, changes] of [MOMENTS.four, MOMENTS.tested]) {
    await stands(page, stage, changes);
    await page.goto(`/run/${ID}`);
    const each = page.getByRole("list", { name: "The approaches" }).getByRole("listitem");
    await expect(each).toHaveCount(4);
    const places = [...(await each.all()), page.getByRole("heading", heading)].map((place) => place.boundingBox());
    const boxes = (await Promise.all(places)).flatMap((box) => box ?? []);
    expect(boxes).toHaveLength(5);
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(a.x + a.width <= b.x + 1 || b.x + b.width <= a.x + 1 || a.y + a.height <= b.y + 1 || b.y + b.height <= a.y + 1).toBe(true);
    // The sentence keeps its distance to them too
    const line = await page.locator("em").boundingBox();
    const first = boxes[0];
    if (!line || !first) throw new Error("Something isn't there.");
    expect(line.x + line.width + 30 <= first.x || first.y + first.height <= line.y).toBe(true);
    // Each keeps enough room for its code
    for (const place of await page.locator("[data-cell]").all()) expect((await place.boundingBox())?.height).toBeGreaterThan(60);
  }
});

test("whoever had to leave is mentioned, and the other one is explained", async ({ page }) => {
  await stands(page, ...MOMENTS.left);
  await page.goto(`/run/${ID}`);
  await expect(page.getByText("A* is out. It was wrong three times in a row.")).toBeVisible();
  await stands(page, ...MOMENTS.explained);
  await expect(page.getByRole("heading", heading)).toHaveText("Done", { timeout: 10_000 });
  await expect(page.locator("strong")).toHaveText("1");
  await expect(page.locator("em")).toHaveText("A* is out. It was wrong three times in a row.");
});

test("a run that was begun on another device is found", async ({ page }) => {
  await stands(page, "checking");
  await page.goto("/");
  await expect(page.locator(".dock")).toContainText("Shortest routeStep 4 of 6");
  await page.locator(".dock button").click();
  await expect(page).toHaveURL(new RegExp(`/run/${ID}$`));
  await expect(page.getByRole("heading", heading)).toHaveText("Checker");
});

test("the six agents open into a list, and Cancel asks once more", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Watch the agents work" }).click();
  const six = page.getByRole("button", { name: /Step \d of 6/ });
  await expect(six).toHaveAttribute("aria-expanded", "false");
  await six.click();
  await expect(page.getByRole("list", { name: "The six agents" }).getByRole("listitem")).toHaveText([/^Finder/, /^Decider/, /^Builders/, /^Checker/, /^Artist/, /^Reviewer/]);
  await expect(page.getByText("Every step is saved.")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", heading)).not.toHaveText("Stopped");
  await page.getByRole("button", { name: "Yes, cancel it" }).click();
  await expect(page.getByRole("heading", heading)).toHaveText("Stopped");
  await expect(page.locator("em")).toHaveText("You cancelled it.");
  const old = page.url();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page).not.toHaveURL(old);
  await expect(page.getByRole("heading", heading)).toHaveText("Finder");
});

test("if nobody found a clear picture, only the drawing is tried again", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(([id, concept]) => localStorage.setItem("run", JSON.stringify({ id, concept, there: false })), [crypto.randomUUID(), UNCLEAR]);
  await page.reload();
  await page.locator(".dock button").click();
  await expect(page.getByRole("heading", heading)).toHaveText("Stopped", { timeout: 25_000 });
  await expect(page.locator("em")).toHaveText(NO_PICTURE);
  await expect(page.getByRole("button", { name: "Start over" })).toBeVisible();
  const address = page.url();
  await page.getByRole("button", { name: "Try the drawing again" }).click();
  // It begins with the Artist, and not with the Finder
  await expect(page.getByRole("heading", heading)).toHaveText(/Artist|Reviewer/);
  await expect(page.getByRole("heading", heading)).toHaveText("Done", { timeout: 15_000 });
  expect(page.url()).toBe(address);
});

test("while the server wakes up, the screen says so, and then it goes on by itself", async ({ page }) => {
  await stands(page, "away");
  await page.goto(`/run/${ID}`);
  await expect(page.getByRole("heading", heading)).toHaveText("Waking up");
  await expect(page.locator("em")).toHaveText("About a minute.");
  await expect(page.locator("strong")).not.toHaveText("0", { timeout: 10_000 });
  await stands(page, "drawing");
  await expect(page.getByRole("heading", heading)).toHaveText("Artist", { timeout: 15_000 });
  await expect(page.locator("strong")).toHaveText("32");
});

test("a run that nobody knows, and an address that can't be one", async ({ page }) => {
  await page.goto(`/run/${ID}`);
  await expect(page.locator("em")).toHaveText("There's no such run.");
  await expect(page.getByRole("link", { name: "All visuals" })).toBeVisible();
  await page.goto("/run/1");
  await expect(page.getByRole("alert")).toContainText("no such page");
});

test("whoever signs out leaves no run behind on this device", async ({ page }) => {
  await stands(page, "checking");
  // The other tests still need this sign-in
  await page.route("**/api/logout", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator(".dock")).toContainText("Shortest route");
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: /Google/ })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("run"))).toBeNull();
});
