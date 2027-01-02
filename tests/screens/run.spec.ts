/** A run as its owner sees it: start it, follow it, leave it and come back, cancel it. */
import { expect, test } from "@playwright/test";
import { UNCLEAR } from "../copy/agents.ts";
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
  await expect(each).toHaveText(["A*1 of 13 wrong", "Dijkstra13 of 13"]);
  await expect(page.locator(".small")).toHaveText("expected 89.2, got 149.6");
  await expect(page.locator("em")).toHaveText("A* broke a rule: “No other route is shorter.”");
  await stands(page, ...MOMENTS.second);
  // Whoever is right only keeps the name. The other one shows what was wrong, and its last version until the next one is there
  await expect(each.first()).toHaveText("DijkstraRight", { timeout: 10_000 });
  await expect(each.last()).toContainText("A*Second tryNo other route is shorter.");
  await expect(page.getByRole("heading", heading)).toHaveText("Builders");
  await stands(page, ...MOMENTS.changed);
  await expect(each.last().locator(".old")).toHaveCount(1, { timeout: 10_000 });
  await expect(each.last().locator(".old")).toContainText("if (!(neighbor in fScore))");
  await expect(each.last().locator(".fresh")).toHaveCount(1);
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
    // Each keeps enough room for its code, and for its tests
    for (const place of await page.locator("[data-cell], .pane:not(.small) .code").all()) expect((await place.boundingBox())?.height).toBeGreaterThan(60);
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
  await expect(page.locator("section em")).toHaveText("The Reviewer sent back all three drawings.");
  await expect(page.getByText("The code is tested and right.", { exact: true })).toBeVisible();
  // Each drawing with what was said about it, drawn by the same player as a finished visual
  const cards = page.getByRole("list", { name: "The drawings" }).getByRole("listitem");
  await expect(cards).toHaveText([/^Drawing 1.*I can’t tell where it starts or ends\.$/, /^Drawing 2.*It looks at places, but finds no route\.$/, /^Drawing 3.*places left.*and counts up\.$/]);
  await expect(cards.locator("[data-approach]")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Start over" })).toBeVisible();
  const address = page.url();
  await page.getByRole("button", { name: "Try the drawing again" }).click();
  // It begins with the Artist, and not with the Finder
  await expect(page.getByRole("heading", heading)).toHaveText(/Artist|Reviewer/);
  await expect(page.getByRole("heading", heading)).toHaveText("Done", { timeout: 15_000 });
  expect(page.url()).toBe(address);
});

test("the log, the code and the facts are one tap away", async ({ page }) => {
  await stands(page, "checking");
  await page.goto(`/run/${ID}`);
  await page.getByRole("button", { name: "Log, code and facts" }).click();
  const sheet = page.getByRole("dialog", { name: "Log, code and facts" });
  const log = sheet.getByRole("list", { name: "Log" }).getByRole("listitem");
  await expect(log).toHaveText(["finderdijkstra-1959paper 1", "finderhart-1968paper 2", "decidercompare2 approaches", "buildersa-star.js106 lines", "buildersdijkstra.js69 lines", "checkera-star.js1 wrong", "checkerexpected 89.2, got 149.6sent back", "checkerdijkstra.js13 of 13"]);
  await sheet.getByRole("button", { name: "Code" }).click();
  await expect(sheet.locator(".code .row")).toHaveCount(106);
  await sheet.getByRole("button", { name: "dijkstra.js" }).click();
  await expect(sheet.locator(".code .row")).toHaveCount(69);
  await sheet.getByRole("button", { name: "Facts" }).click();
  await expect(sheet.locator(".facts li")).toHaveText(["Finder2 papers", "Decider2 approaches", "Builders2 tries", "Checker26 examples"]);
  // No model was asked, so nothing is said about one
  await expect(sheet.getByText("request")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await page.getByRole("button", { name: "Log, code and facts" }).click();
  // The newest line is in sight
  await sheet.getByRole("button", { name: "Log", exact: true }).click();
  await expect(log.last()).toBeInViewport();
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toBeHidden();
});

test("the drawing of a run is there as soon as the Artist has drawn it", async ({ page }) => {
  for (const stage of ["drawing", "ready"] as const) {
    await stands(page, stage);
    await page.goto(`/run/${ID}`);
    await expect(page.locator(".whole [data-approach]")).toHaveCount(2);
    await expect(page.locator(".whole figcaption")).toHaveText(["A*", "Dijkstra"]);
  }
  await stands(page, "reviewing");
  await page.goto(`/run/${ID}`);
  // The start, the middle and the end, on both sizes, each with both approaches
  await expect(page.getByRole("list", { name: "The pictures" }).getByRole("listitem")).toHaveCount(6);
  await expect(page.locator(".six-pictures [data-approach]")).toHaveCount(12);
});

test("nothing reaches over the edge of the Stopped screen, also in a low window", async ({ page }) => {
  for (const size of [undefined, (page.viewportSize()?.width ?? 0) < 1000 ? { width: 360, height: 620 } : { width: 1180, height: 620 }]) {
    if (size) await page.setViewportSize(size);
    await stands(page, ...MOMENTS.unclear);
    await page.goto(`/run/${ID}`);
    const cards = page.getByRole("list", { name: "The drawings" }).getByRole("listitem");
    await expect(cards).toHaveCount(3);
    const [card, words, button] = await Promise.all([cards.first(), page.getByRole("heading", heading), page.getByRole("button", { name: "Start over" })].map((one) => one.boundingBox()));
    if (!card || !words || !button) throw new Error("Something isn't there.");
    expect(card.height).toBeGreaterThan(170);
    expect(words.x + words.width <= card.x || card.y + card.height <= words.y).toBe(true);
    expect(button.y + button.height).toBeLessThanOrEqual(page.viewportSize()?.height ?? 0);
    for (const svg of await cards.locator("[data-approach]").all()) expect((await svg.boundingBox())?.height).toBeGreaterThan(40);
  }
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
