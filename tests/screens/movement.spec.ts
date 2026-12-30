import { expect, type Locator, type Page, test } from "@playwright/test";

const GALLERY = "http://127.0.0.1:4174/";
const open = async (page: Page) => {
  await page.goto(GALLERY);
  await page.getByRole("heading", { name: "Gallery" }).waitFor();
};
const conceptOf = (page: Page, name: string): Locator => page.locator("section", { has: page.getByRole("heading", { name, exact: true }) });
const xOf = async (bar: Locator) => Number(await bar.last().getAttribute("x"));

test("the buttons play, pause, step and start again", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page);
  const sorting = conceptOf(page, "Sorting");
  const at = sorting.locator("output");
  const press = (name: string) => sorting.getByRole("button", { name, exact: true }).click();

  await press("Forward");
  await expect(at).toHaveText("2 of 16");
  await press("Forward");
  await expect(at).toHaveText("3 of 16");
  await press("Back");
  await expect(at).toHaveText("2 of 16");

  await sorting.getByRole("combobox").selectOption("4");
  await press("Play");
  await expect(at).toHaveText(/^[5-9] of 16$/);
  await press("Pause");
  const stopped = await at.textContent();
  await page.waitForTimeout(600);
  await expect(at).toHaveText(stopped ?? "");
  await press("Play");
  await expect(at).toHaveText("16 of 16", { timeout: 15_000 });
  await expect(sorting.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await expect(sorting.getByText("All in order.").first()).toBeVisible();
  await press("Restart");
  await expect(at).toHaveText("1 of 16");
});

test("bars slide, and with less motion they are there at once", async ({ page }) => {
  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    await page.emulateMedia({ reducedMotion });
    await open(page);
    const sorting = conceptOf(page, "Sorting");
    await sorting.getByRole("slider").fill("2");
    const bar = sorting.locator('[data-approach="neighbours"] [data-part="bar-70"] rect');
    const places = await sorting.evaluate(async (section) => {
      const found = new Set<string>();
      const look = () => {
        const all = section.querySelectorAll('[data-approach="neighbours"] [data-part="bar-70"] rect:first-child');
        found.add(all[all.length - 1]?.getAttribute("x") ?? "");
      };
      look();
      [...section.querySelectorAll("button")].find((one) => one.textContent === "Forward")?.click();
      const end = performance.now() + 900;
      while (performance.now() < end) {
        look();
        await new Promise(requestAnimationFrame);
      }
      return [...found].map(Number);
    });
    expect(places.at(-1)).toBeGreaterThan(places[0] ?? Infinity);
    expect(await xOf(bar.first())).toBeCloseTo(places.at(-1) ?? 0, 1);
    if (reducedMotion === "reduce") expect(places).toHaveLength(2);
    else expect(places.length).toBeGreaterThan(5);
  }
});

test("a canvas shows the same picture as the page does", async ({ page }) => {
  await open(page);
  const different = await page.evaluate(() => window.compare());
  // The edges of forms and letters are smoothed in slightly different ways
  for (const [name, share] of Object.entries(different)) expect(share, name).toBeLessThan(0.01);
  expect(Object.keys(different).length).toBeGreaterThan(5);
});
