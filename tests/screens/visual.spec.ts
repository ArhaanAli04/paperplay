import { expect, type Page, test } from "@playwright/test";

const open = async (page: Page, concept: string, count?: number) => {
  await page.goto(`http://127.0.0.1:4174/visual.html?concept=${concept}${count ? `&count=${count}` : ""}`);
  await page.locator(".picture > *").waitFor();
  await page.evaluate(() => document.fonts.ready);
};
const at = (page: Page) => page.locator("output");
const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** The rooms of the approaches, as rows of places on the screen. */
const roomsOf = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll("[data-approach] > rect:first-child")].map((room) => room.getBoundingClientRect()).map(({ left, right, top, bottom }) => ({ left, right, top, bottom })));

for (const colorScheme of ["light", "dark"] as const) {
  for (const [count, concept] of [[1, "search"], [2, "route"], [3, "memory"], [4, "route"], [4, "sorting"]] as const) {
    test(`${count} of ${concept} in ${colorScheme}: everything is where it should be`, async ({ page }, info) => {
      await page.emulateMedia({ colorScheme });
      await open(page, concept, count);
      const phone = info.project.name === "phone";
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
      const rooms = await roomsOf(page);
      expect(rooms).toHaveLength(count);
      const rows = new Set(rooms.map(({ top }) => Math.round(top))).size;
      expect(rows).toBe(phone && count > 2 ? 2 : 1);
      // The buttons can always be reached, and don't cover a picture that fits above them
      await expect(press(page, "Play")).toBeInViewport({ ratio: 1 });
      const controls = await page.locator(".controls").boundingBox();
      if (!controls) throw new Error("There are no controls.");
      for (const room of rooms) expect(room.bottom).toBeLessThanOrEqual(controls.y);
      if (phone) {
        for (const button of await page.locator(".controls button").all()) expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(52);
        return;
      }
      // On the laptop, nothing has to be scrolled into view, and the column at the side stays clear of the pictures
      await expect(page.locator(".controls")).toBeInViewport({ ratio: 1 });
      const papers = page.getByRole("complementary");
      await expect(papers).toBeInViewport({ ratio: 1 });
      const [column, words] = [await papers.boundingBox(), await page.evaluate(() => [...document.querySelectorAll(".picture text")].map((text) => text.getBoundingClientRect()).map(({ left, bottom }) => ({ left, bottom })))];
      if (!column) throw new Error("There is no column with the papers.");
      for (const room of rooms) expect(room.right).toBeLessThan(column.x);
      for (const word of words.filter(({ left }) => left >= column.x - 2)) expect(word.bottom).toBeLessThanOrEqual(column.y + 1);
      expect(controls.x + controls.width).toBeLessThan(column.x);
    });
  }
}

test("a finger or a mouse plays, stops and steps", async ({ page, hasTouch }) => {
  await open(page, "sorting");
  // "force", since a button that has nothing to do right now can be pressed all the same
  const push = async (name: string) => (hasTouch ? press(page, name).tap({ force: true }) : press(page, name).click({ force: true }));
  await push("One step forward");
  await expect(at(page)).toHaveText("2 of 16");
  await push("One step back");
  await expect(at(page)).toHaveText("1 of 16");
  await push("One step back");
  await expect(at(page)).toHaveText("1 of 16");
  await page.getByRole("combobox", { name: "Speed" }).selectOption("4");
  await push("Play");
  await expect(at(page)).toHaveText(/^[4-9] of 16$/);
  await push("Pause");
  const stopped = await at(page).textContent();
  await page.waitForTimeout(500);
  await expect(at(page)).toHaveText(stopped ?? "");
  await push("Play");
  await expect(at(page)).toHaveText("16 of 16");
  await expect(press(page, "Play")).toBeVisible();
  await push("Start again");
  await expect(at(page)).toHaveText("1 of 16");
  await page.getByRole("slider", { name: "Step" }).fill("9");
  await expect(at(page)).toHaveText("9 of 16");
  await expect(page.locator('[data-approach="neighbours"]')).toHaveAttribute("data-step", "9");
});

test("the keyboard plays and steps, also right after a click", async ({ page }) => {
  await open(page, "sorting");
  await page.keyboard.press("ArrowRight");
  await expect(at(page)).toHaveText("2 of 16");
  await page.keyboard.press("ArrowRight");
  await expect(at(page)).toHaveText("3 of 16");
  await page.keyboard.press("ArrowLeft");
  await expect(at(page)).toHaveText("2 of 16");
  await press(page, "One step forward").click();
  await expect(at(page)).toHaveText("3 of 16");
  await page.keyboard.press("Space");
  await expect(press(page, "Pause")).toBeVisible();
  await expect(at(page)).toHaveText(/^[5-9] of 16$/);
  await page.keyboard.press("Space");
  await expect(press(page, "Play")).toBeVisible();
  // Who goes there with Tab presses the button itself
  await press(page, "Start again").focus();
  await page.keyboard.press("Tab");
  await expect(press(page, "One step back")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(press(page, "Play")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(press(page, "Pause")).toBeVisible();
  await page.keyboard.press("Space");
  await expect(press(page, "Play")).toBeVisible();
  // On the slider, the arrow keys move the slider, and only by one
  const before = Number((await at(page).textContent())?.split(" ")[0]);
  await page.getByRole("slider", { name: "Step" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(at(page)).toHaveText(`${before + 1} of 16`);
});

test("the papers are one tap away on the phone, and in view on the laptop", async ({ page }, info) => {
  await open(page, "route");
  const link = page.locator("a").first();
  if (info.project.name === "phone") {
    await expect(link).toBeHidden();
    await press(page, "Papers").tap();
    await expect(page.getByRole("dialog")).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("link", { name: "A Note on Two Problems" })).toBeVisible();
    await press(page, "Close").tap();
    await expect(page.getByRole("dialog")).toBeHidden();
    await press(page, "Papers").tap();
    await page.touchscreen.tap(100, 60);
    await expect(page.getByRole("dialog")).toBeHidden();
  } else {
    await expect(page.getByRole("link", { name: "Dijkstra, 1959" })).toBeInViewport();
    await expect(page.getByRole("link", { name: "A*, 1968" })).toBeInViewport();
  }
  await expect(link).toHaveAttribute("href", /^https:/);
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
});

test("a narrow window gets the phone's layout, and the step stays", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "a phone's window doesn't get narrower");
  await open(page, "memory");
  await page.keyboard.press("ArrowRight");
  await expect(at(page)).toHaveText("2 of 12");
  await page.setViewportSize({ width: 900, height: 768 });
  await expect(page.locator("main")).toHaveClass("visual phone");
  await expect(at(page)).toHaveText("2 of 12");
  expect(new Set((await roomsOf(page)).map(({ top }) => Math.round(top))).size).toBe(2);
  await page.setViewportSize({ width: 1366, height: 768 });
  await expect(page.locator("main")).toHaveClass("visual laptop");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(at(page)).toHaveText("2 of 12");
});

test("someone who can't see the picture hears what happens", async ({ page }) => {
  await open(page, "route");
  await expect(page.getByRole("img")).toHaveAttribute("aria-label", /Find the shortest way from K to L\..*Dijkstra: 1 place checked\. Checks K\./);
  await press(page, "One step forward").click();
  await expect(page.locator("[aria-live]")).toHaveText(/Dijkstra: 2 places checked\. Checks A\./);
});
