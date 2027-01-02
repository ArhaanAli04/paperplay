/** The owner's own visuals on the start page: a new one comes first, and a long press or a right click offers Delete. */
import { expect, type Locator, type Page, test } from "@playwright/test";
import { OPEN } from "../copy/agents.ts";
import { ID, stands } from "./run.ts";
import { has, listed, MINE } from "./saved.ts";

// Without the service worker, so that the answers can be made-up ones
test.use({ serviceWorkers: "block" });
const AGENTS = "http://127.0.0.1:4176";
const cards = (page: Page) => page.locator(".card b");
const sheet = (page: Page) => page.getByRole("dialog");
const THREE = ["Shortest route", "How a chatbot picks its next word", "How birds flock"];

/** What a finger does that stays where it is. Playwright can only tap. */
const press = (on: Locator, time: number) =>
  on.evaluate(async (element, rests) => {
    const { x, y } = element.getBoundingClientRect();
    const send = (type: string) => element.dispatchEvent(new PointerEvent(type, { pointerId: 5, pointerType: "touch", isPrimary: true, bubbles: true, cancelable: true, clientX: x + 60, clientY: y + 60 }));
    send("pointerdown");
    await new Promise((done) => setTimeout(done, rests));
    send("pointerup");
    element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1, clientX: x + 60, clientY: y + 60 }));
  }, time);

test("the owner's own visuals come first, and open", async ({ page }) => {
  const [first] = MINE;
  if (!first) throw new Error("There is none.");
  await has(page, [first]);
  await page.goto("/");
  await expect(cards(page)).toHaveText([first.concept, ...THREE]);
  await page.getByRole("link", { name: first.concept }).click();
  await expect(page).toHaveURL(new RegExp(`/watch/${first.id}$`));
  await expect(page.locator(".pic [data-approach]")).toHaveCount(first.approaches.length);
});

test("a long press offers Delete, asks once, and then the visual is gone", async ({ page }) => {
  const gone = await has(page, MINE.slice(0, 2));
  await page.goto("/");
  const birds = page.getByRole("link", { name: "How birds flock" });
  await expect(birds).toBeVisible();
  // A tap that took a little longer is still a tap
  await press(birds, 120);
  await expect(page).toHaveURL(/\/watch\/birds$/);
  await page.goBack();
  await press(birds, 700);
  await expect(sheet(page)).toBeVisible();
  // Whoever lets go doesn't open it
  await expect(page).toHaveURL(/:4173\/$/);
  await expect(sheet(page)).toContainText("How birds flock");
  await sheet(page).getByRole("button", { name: "Delete" }).click();
  await expect(sheet(page)).toContainText("Delete it for good?");
  expect(gone).toEqual([]);
  await sheet(page).getByRole("button", { name: "Keep it" }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(cards(page)).toHaveCount(5);
  // The next time, it asks anew
  await press(birds, 700);
  await sheet(page).getByRole("button", { name: "Delete" }).click();
  await sheet(page).getByRole("button", { name: "Delete" }).click();
  await expect(cards(page)).toHaveText([...MINE.slice(0, 2).map(({ concept }) => concept), ...THREE.slice(0, 2)]);
  await expect(sheet(page)).toBeHidden();
  expect(gone).toEqual(["birds"]);
  await page.reload();
  await expect(cards(page)).toHaveCount(4);
  await page.goto("/watch/birds");
  await expect(page.getByRole("alert")).toHaveText("There’s no such visual.");
});

test("a right click does the same, and so does the keyboard", async ({ page }) => {
  await has(page, []);
  await page.goto("/");
  const route = page.getByRole("link", { name: "Shortest route" });
  await route.click({ button: "right" });
  await expect(sheet(page)).toContainText("Dijkstra and A*");
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  await route.focus();
  await page.keyboard.press("Delete");
  await expect(sheet(page)).toContainText("Shortest route");
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  // For whoever has the page read out, each card has a button too
  await page.getByRole("button", { name: "Delete How birds flock" }).focus();
  await page.keyboard.press("Enter");
  await expect(sheet(page)).toContainText("How birds flock");
});

test("if it can't be deleted, it says why and stays", async ({ page }) => {
  await has(page, []);
  await page.goto("/");
  await page.getByRole("link", { name: "Shortest route" }).click({ button: "right" });
  await sheet(page).getByRole("button", { name: "Delete" }).click();
  await page.route("**/api/visuals/*", (route) => route.fulfill({ status: 503, json: { problem: "no" } }), { times: 1 });
  await sheet(page).getByRole("button", { name: "Delete" }).click();
  await expect(sheet(page)).toContainText("That didn’t work.");
  await expect(cards(page)).toHaveCount(3);
  await sheet(page).getByRole("button", { name: "Try again" }).click();
  await expect(cards(page)).toHaveCount(2);
});

test("once all are deleted, the page says what will be there", async ({ page }) => {
  await has(page, MINE.slice(0, 1), false);
  await page.goto("/");
  await page.locator(".card").click({ button: "right" });
  for (let i = 0; i < 2; i++) await sheet(page).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Your visuals will be here.")).toBeVisible();
});

test("a visual that was just made shows at once, although the store doesn't have it yet", async ({ page }) => {
  const [mine] = MINE;
  if (!mine) throw new Error("There is none.");
  await stands(page, "ready", { visual: mine.id });
  for (const [what, json] of [["visuals", [listed(mine)]], [`visuals/${mine.id}`, mine]] as const) await page.route(`${AGENTS}/${what}`, (route) => route.fulfill({ headers: OPEN, json }));
  await page.goto(`/run/${ID}`);
  await page.getByRole("link", { name: "Watch it" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(mine.concept);
  await page.getByRole("link", { name: "All visuals" }).click();
  await expect(cards(page)).toHaveText([mine.concept, ...THREE]);
  // Also after a new start, because the agent server says what it has made
  await page.reload();
  await expect(cards(page)).toHaveText([mine.concept, ...THREE]);
  await page.getByRole("link", { name: mine.concept }).click();
  await expect(page.locator(".pic [data-approach]")).toHaveCount(mine.approaches.length);
});
