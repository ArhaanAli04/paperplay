import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("http://127.0.0.1:4174/");
  await page.getByRole("heading", { name: "Gallery" }).waitFor();
});

test("shows every kind of part, and fits the screen without scrolling sideways", async ({ page }) => {
  for (const type of ["dot", "line", "pointer", "box", "cell", "bar"]) expect(await page.locator(`[data-type="${type}"]`).count(), type).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
});

test("every concept can be moved to its last step", async ({ page }) => {
  const sections = page.locator("section", { has: page.getByRole("slider") });
  await expect(sections).toHaveCount(9);
  for (const section of await sections.all()) {
    await section.getByRole("slider").press("End");
    const steps = (await section.locator("output").textContent())?.split(" of ") ?? [];
    expect(steps[0]).toBe(steps[1]);
  }
  await expect(page.getByText("Found 23.")).toBeVisible();
  await expect(page.locator('[data-approach="drop"] [data-part="computer-3"]')).toHaveAttribute("data-colour", "rejected");
});

test("turning the device keeps the step", async ({ page }) => {
  const search = page.locator("section", { has: page.getByRole("heading", { name: "Binary search" }) });
  await search.getByRole("slider").fill("2");
  await expect(search.locator("output")).toHaveText("2 of 3");
  const before = await search.locator("svg").getAttribute("width");
  await page.setViewportSize((page.viewportSize()?.width ?? 0) > 700 ? { width: 390, height: 844 } : { width: 844, height: 390 });
  await expect(search.locator("svg")).not.toHaveAttribute("width", before ?? "");
  await expect(search.locator("output")).toHaveText("2 of 3");
});

test("the gallery isn't part of the app", async ({ page }) => {
  await page.goto("/tests/gallery/index.html");
  await expect(page.getByRole("heading", { name: "Gallery" })).toHaveCount(0);
});
