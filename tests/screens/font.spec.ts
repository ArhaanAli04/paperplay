import { expect, test } from "@playwright/test";
import { type Weight, widthOf } from "../../player/font/measure.ts";

const TEXTS = ["Found the way.", "How a chatbot picks its next word", "9 places checked", "60% lined up", "A* — “K” to “L”"];

test("a text is as wide in the browser as the layouts expect", async ({ page }) => {
  await page.goto("/");
  for (const weight of [400, 600] satisfies Weight[]) {
    const widths = await page.evaluate(
      async ({ texts, bold }) => {
        await document.fonts.load(`${bold} 14px Inter`);
        const svg = document.body.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "svg"));
        return texts.map((text) => {
          const one = svg.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "text"));
          one.setAttribute("style", `font: ${bold} 14px Inter; text-rendering: geometricPrecision; letter-spacing: 0`);
          one.textContent = text;
          return one.getComputedTextLength();
        });
      },
      { texts: TEXTS, bold: weight },
    );
    for (const [i, text] of TEXTS.entries()) {
      const expected = widthOf(text, 14, weight);
      expect(Math.abs((widths[i] ?? 0) - expected) / expected, `"${text}" is ${widths[i]} wide, and ${expected} was expected`).toBeLessThan(0.01);
    }
  }
});
