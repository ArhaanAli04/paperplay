import { expect, test } from "@playwright/test";
import { drawStep } from "../../player/draw/draw.ts";
import { write } from "../../player/draw/element.ts";
import { exampleOf, knownConcept } from "../layouts/examples.ts";

/** Puts a picture into the app's page, where the font is. */
const show = (picture: string) => {
  const parsed = new DOMParser().parseFromString(picture, "image/svg+xml");
  const problem = parsed.querySelector("parsererror")?.textContent;
  if (problem) throw new Error(problem);
  document.body.replaceChildren(document.importNode(parsed.documentElement, true));
};

test("every word of a picture stays where the layout put it", async ({ page }, info) => {
  await page.goto("/");
  await page.evaluate(() => Promise.all([400, 600].map((weight) => document.fonts.load(`${weight} 14px Inter`))));
  const { plan, shown } = knownConcept("route");
  const drawn = drawStep(plan, shown, 10, info.project.name === "phone" ? "phone" : "laptop", "light");
  if (!drawn.ok) throw new Error(drawn.problems.join(" "));
  await page.evaluate(show, write(drawn.picture));
  const outside = await page.evaluate(() => {
    const room = document.querySelector("svg")?.getBoundingClientRect();
    return [...document.querySelectorAll("text")].filter((text) => {
      const box = text.getBoundingClientRect();
      return !room || box.width === 0 || box.left < room.left - 2 || box.right > room.right + 2 || box.bottom > room.bottom + 2;
    }).length;
  });
  expect(outside).toBe(0);
  await expect(page.locator('[data-part="place-F"][data-colour="seen"]')).toHaveCount(1);
  await expect(page.locator('[data-colour="result"][data-type="line"]')).toHaveCount(8);
});

test("web code in a name shows up as plain letters, and never runs", async ({ page }) => {
  await page.goto("/");
  let ran = false;
  page.on("dialog", (dialog) => {
    ran = true;
    void dialog.dismiss();
  });
  const evil = `<img src=x onerror=alert(1)>`;
  const { plan, record } = exampleOf("circle", 3, 1);
  record.example = { things: [{ name: "A" }, { name: "B" }, { name: evil }], lines: [] };
  const drawn = drawStep(plan, [{ name: "</text><script>alert(2)</script>", record }], 1, "laptop", "dark");
  if (!drawn.ok) throw new Error(drawn.problems.join(" "));
  await page.evaluate(show, write(drawn.picture));
  await expect(page.locator("text", { hasText: evil })).toHaveCount(1);
  await expect(page.locator("svg script, svg img")).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(ran).toBe(false);
});
