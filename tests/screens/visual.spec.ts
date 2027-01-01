import { expect, type Page, test } from "@playwright/test";

/** With less motion, a visual doesn't start by itself, so a test can go step by step. */
const open = async (page: Page, concept: string, count?: number, reducedMotion: "reduce" | "no-preference" = "reduce") => {
  await page.emulateMedia({ reducedMotion });
  await page.goto(`http://127.0.0.1:4174/visual.html?concept=${concept}${count ? `&count=${count}` : ""}`);
  await page.locator(".pic > *").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
};
const at = (page: Page) => page.locator("output");
const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const slider = (page: Page) => page.getByRole("slider", { name: "Step" });

/** Everything that's on this screen, and what is wrong with where it is. */
const wrongs = (page: Page) =>
  page.evaluate(() => {
    const wrong: string[] = [];
    const { box, letters, inside, meet } = {
      box: (element: Element) => element.getBoundingClientRect(),
      /** The words themselves, not the element around them, which can be wider. */
      letters: (element: Element) => {
        // A number is lower than the line that its letters would get
        if (element.matches("strong")) return [element.getBoundingClientRect()];
        const range = document.createRange();
        range.selectNodeContents(element);
        return [...range.getClientRects()];
      },
      inside: (a: DOMRect, b: DOMRect, slack: number) => a.left >= b.left - slack && a.right <= b.right + slack && a.top >= b.top - slack && a.bottom <= b.bottom + slack,
      meet: (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1,
    };
    const rooms = [...document.querySelectorAll(".panels > section")];
    const paper = new DOMRect(0, 0, document.documentElement.clientWidth, document.documentElement.scrollHeight);
    for (const [i, room] of rooms.entries()) {
      const pic = room.querySelector(".pic");
      if (!pic) return [`${i}: no picture`];
      if (box(pic).width < 120 || box(pic).height < 90) wrong.push(`${i}: the picture has only ${box(pic).width} by ${box(pic).height}`);
      for (const word of room.querySelectorAll(".say > *")) {
        for (const line of letters(word)) {
          if (!inside(line, box(room), 3) || !inside(line, paper, 0)) wrong.push(`${i}: "${word.textContent}" leaves its room`);
          if (meet(line, box(pic))) wrong.push(`${i}: "${word.textContent}" lies on the picture`);
        }
      }
      // Every part and label of the picture is within its frame, so nothing was cut away. Light may reach out of it
      for (const part of pic.querySelectorAll("[data-part], text")) if (!inside(box(part), box(pic), 3)) wrong.push(`${i}: ${part.textContent || part.getAttribute("data-part")} reaches out of the picture`);
      for (const other of rooms.slice(i + 1)) if (meet(box(room), box(other))) wrong.push(`${i}: lies on another approach`);
    }
    // In a low window, the page scrolls behind the controls
    const low = document.documentElement.scrollHeight > window.innerHeight;
    const around = [...document.querySelectorAll(`.visual > header h1, .question, .legend${low ? "" : ", .line"}`)];
    // The slider in the line may be larger than what can be seen of it, for fingers
    const place = (one: Element) => (one.className === "line" ? [box(one)] : letters(one));
    for (const [i, one] of around.entries()) {
      const lines = place(one);
      for (const line of lines) {
        if (!inside(line, paper, 0)) wrong.push(`"${one.textContent}" leaves the page`);
        for (const room of rooms) if (meet(line, box(room))) wrong.push(`"${one.textContent}" lies on an approach`);
        for (const other of around.slice(i + 1)) if (place(other).some((there) => meet(line, there))) wrong.push(`"${one.textContent}" lies on "${other.textContent}"`);
      }
    }
    if (document.documentElement.scrollWidth > window.innerWidth) wrong.push("the page scrolls sideways");
    return wrong;
  });

for (const [count, concept] of [[1, "search"], [1, "memory"], [2, "route"], [2, "words"], [2, "birds"], [3, "memory"], [3, "sorting"], [4, "route"], [4, "sorting"], [4, "memory"]] as const) {
  test(`${count} of ${concept}: everything is where it should be, at every step`, async ({ page }, info) => {
    await open(page, concept, count);
    await expect(page.locator(".pic > *")).toHaveCount(count);
    const steps = Number(await slider(page).getAttribute("max"));
    const places = () => page.locator(".pic").evaluateAll((all) => all.map((one) => one.getBoundingClientRect()).map(({ x, y, width, height }) => [x, y, width, height].map(Math.round).join(" ")));
    const first = await places();
    for (let step = 1; step <= steps; step++) {
      await slider(page).fill(String(step));
      await expect(at(page)).toHaveText(`${step} of ${steps}`);
      expect(await wrongs(page), `step ${step}`).toEqual([]);
      // Longer words never push the picture away
      expect(await places(), `step ${step}`).toEqual(first);
    }
    // All of it is on the screen, without scrolling
    for (const seen of [".visual > header", ".controls", ".line"]) await expect(page.locator(seen)).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);
    const least = info.project.name === "phone" ? 48 : 44;
    for (const button of await page.locator(".controls button").all()) expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(least);
  });
}

for (const [width, height] of [[360, 600], [844, 390], [1024, 600]] as const) {
  test(`a window of ${width} by ${height}: the buttons are always there, and nothing lies on anything`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const [count, concept] of [[1, "search"], [2, "route"], [4, "sorting"]] as const) {
      await open(page, concept, count);
      expect(await wrongs(page), concept).toEqual([]);
      await expect(press(page, "Play")).toBeInViewport({ ratio: 1 });
    }
  });
}

test("while the code runs, nothing lies on anything, and the pictures stay where they are", async ({ page }) => {
  const rooms = () => page.locator(".pic").evaluateAll((all) => all.map((one) => one.getBoundingClientRect()).map(({ x, y, width, height }) => [x, y, width, height].map(Math.round).join(" ")));
  for (const [concept, count] of [["route", 1], ["route", 2], ["next-word", 2], ["birds", 3], ["birds", 4]] as const) {
    await open(page, concept, count, "no-preference");
    await press(page, "Pause").click();
    const before = await rooms();
    await press(page, "Run it again").click();
    for (const words of ["Runs on this device.", "Ran here in"]) {
      await expect(page.locator(".say").first()).toContainText(words, { timeout: 15_000 });
      expect(await wrongs(page), `${count} of ${concept}: ${words}`).toEqual([]);
      expect(await rooms(), `${count} of ${concept}: ${words}`).toEqual(before);
      await expect(press(page, "Run it again")).toBeInViewport({ ratio: 1 });
    }
  }
});

test("a run that takes long can be stopped, and one that fails says so", async ({ page }) => {
  await open(page, "route");
  let letGo: (() => void) | undefined;
  const held = new Promise<void>((done) => {
    letGo = done;
  });
  await page.route("**/*.wasm", async (route) => {
    await held;
    await route.abort();
  }, { times: 1 });
  await press(page, "Run it again").click();
  await press(page, "Stop").click();
  await expect(page.locator(".say").first()).toContainText("1place checked");
  await expect(press(page, "Run it again")).toBeVisible();
  await press(page, "Run it again").click();
  letGo?.();
  await expect(page.locator(".say").first()).toContainText("No internet to run it.");
  await expect(page.locator(".say").first()).toContainText("places checked");
});

test("a visual starts by itself, unless somebody wants less motion", async ({ page }) => {
  await open(page, "sorting", undefined, "no-preference");
  await expect(press(page, "Pause")).toBeVisible();
  await expect(at(page)).toHaveText(/^[2-9] of 16$/);
  await open(page, "sorting");
  await page.waitForTimeout(2000);
  await expect(at(page)).toHaveText("1 of 16");
});

test("a finger or a mouse plays, stops and steps", async ({ page, hasTouch }) => {
  await open(page, "sorting", undefined, "no-preference");
  // "force", since a button that has nothing to do right now can be pressed all the same
  const push = async (name: string) => (hasTouch ? press(page, name).tap({ force: true }) : press(page, name).click({ force: true }));
  await slider(page).fill("2");
  await expect(at(page)).toHaveText("2 of 16");
  await push("One step back");
  await expect(at(page)).toHaveText("1 of 16");
  await push("One step back");
  await expect(at(page)).toHaveText("1 of 16");
  await push("One step forward");
  await expect(at(page)).toHaveText("2 of 16");
  await push("Speed 1×");
  await push("Speed 2×");
  await push("Play");
  await expect(at(page)).toHaveText(/^[4-9] of 16$/);
  await push("Pause");
  const stopped = await at(page).textContent();
  await page.waitForTimeout(500);
  await expect(at(page)).toHaveText(stopped ?? "");
  await push("Play");
  await expect(at(page)).toHaveText("16 of 16");
  await push("Play again");
  await expect(at(page)).toHaveText(/^[1-9] of 16$/);
  await push("Pause");
  await slider(page).fill("9");
  await expect(at(page)).toHaveText("9 of 16");
  await expect(page.locator('[data-approach="neighbours"]')).toHaveAttribute("data-step", "9");
  // The line shows it too: 8 of the 15 ways between the steps
  const [line, way] = [await page.locator(".line").boundingBox(), await page.locator(".line .way").boundingBox()];
  expect((way?.width ?? 0) / (line?.width ?? 1)).toBeCloseTo(8 / 15, 1);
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
  await press(page, "One step back").focus();
  await page.keyboard.press("Tab");
  await expect(press(page, "Play")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(press(page, "Pause")).toBeVisible();
  await page.keyboard.press("Space");
  await expect(press(page, "Play")).toBeVisible();
  // On the slider, the arrow keys move the slider, and only by one
  const before = Number((await at(page).textContent())?.split(" ")[0]);
  await slider(page).focus();
  await page.keyboard.press("ArrowRight");
  await expect(at(page)).toHaveText(`${before + 1} of 16`);
});

test("the papers are one tap away, and close in three ways", async ({ page }) => {
  await open(page, "route");
  const [sheet, link] = [page.getByRole("dialog"), page.locator("dialog a").first()];
  await expect(link).toBeHidden();
  await press(page, "Papers").click();
  await expect(sheet).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("link", { name: "A Note on Two Problems" })).toBeVisible();
  await expect(sheet).toContainText("1959");
  await expect(link).toHaveAttribute("href", /^https:/);
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  await press(page, "Close").click();
  await expect(sheet).toBeHidden();
  await press(page, "Papers").click();
  await page.mouse.click(100, 40);
  await expect(sheet).toBeHidden();
  await press(page, "Papers").click();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
});

test("a narrow window gets the phone's layout, and the step stays", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "a phone's window doesn't get narrower");
  await open(page, "memory");
  const rows = () => page.locator(".pic").evaluateAll((all) => new Set(all.map((one) => Math.round(one.getBoundingClientRect().top))).size);
  expect(await rows()).toBe(1);
  await page.keyboard.press("ArrowRight");
  await expect(at(page)).toHaveText("2 of 12");
  await page.setViewportSize({ width: 900, height: 768 });
  await expect.poll(rows).toBe(3);
  await expect(at(page)).toHaveText("2 of 12");
  await page.setViewportSize({ width: 1366, height: 768 });
  await expect.poll(rows).toBe(1);
  await expect(at(page)).toHaveText("2 of 12");
});

test("someone who can't see the picture hears what happens", async ({ page }) => {
  await open(page, "route");
  await expect(page.getByRole("img").first()).toHaveAttribute("aria-label", /Dijkstra: 1 place checked\. Checks K\./);
  await press(page, "One step forward").click();
  await expect(page.locator("[aria-live]")).toHaveText(/Find the shortest way from K to L\..*Dijkstra: 2 places checked\. Checks A\./);
});
