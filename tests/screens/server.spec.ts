import { readdirSync, readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

/** The agent server draws without a browser. Its saved pictures have to show what the app shows, in both browsers. */
const FOLDER = new URL("../server/", import.meta.url);
const CASES = readdirSync(FOLDER).filter((name) => name.endsWith(".png")).map((file) => {
  const [, concept = "", step = "", size = "", theme = ""] = /^(.+)-(\d+)-(phone|laptop)-(light|dark)\.png$/.exec(file) ?? [];
  return { file, concept, step, size, theme };
});

/**
 * Letters and edges come out a little different in every program. On Day 13 that was 0.2 to 0.9 dots of 1000, always the
 * same on six machines. The smallest real change, one dot on the map moving on by a step, was 1.6.
 */
const MOST = 0.0012;

/** The picture as the browser paints it, alone in the corner of the window. */
async function painted(page: Page, concept: string, step: string, theme: "light" | "dark"): Promise<Buffer> {
  await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
  await page.goto(`http://127.0.0.1:4174/visual.html?concept=${concept}&count=2`);
  await page.locator(".picture > svg").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole("slider", { name: "Step" }).fill(step);
  await expect(page.locator(`.picture > svg [data-step="${step}"]`).first()).toBeAttached();
  const clip = await page.evaluate(() => {
    const picture = document.querySelector<SVGSVGElement>(".picture > svg");
    if (!picture) throw new Error("there's no picture");
    const { width, height } = picture.viewBox.baseVal;
    // Moved out of the app, so that no style of the page reaches it
    picture.setAttribute("style", `position: fixed; left: 0; top: 0; width: ${width}px; height: ${height}px`);
    document.body.replaceChildren(picture);
    return { x: 0, y: 0, width, height };
  });
  return page.screenshot({ clip, scale: "device" });
}

/** The share of dots without a dot of about the same colour in the other picture, at the same place or right beside it. */
const different = (page: Page, one: Buffer, other: Buffer) =>
  page.evaluate(async (files) => {
    const [a, b] = await Promise.all(files.map(async (file) => {
      const image = new Image();
      image.src = `data:image/png;base64,${file}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      Object.assign(canvas, { width: image.naturalWidth, height: image.naturalHeight });
      const context = canvas.getContext("2d");
      context?.drawImage(image, 0, 0);
      return { width: canvas.width, height: canvas.height, dots: context?.getImageData(0, 0, canvas.width, canvas.height).data ?? new Uint8ClampedArray() };
    }));
    if (!a || !b || Math.abs(a.width - b.width) > 1 || Math.abs(a.height - b.height) > 1) return 1;
    const [width, height] = [Math.min(a.width, b.width), Math.min(a.height, b.height)];
    const lonely = (from: typeof a, to: typeof a) => {
      let count = 0;
      for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
        let least = Infinity;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const [i, j] = [(y * from.width + x) * 4, ((y + dy) * to.width + x + dx) * 4];
          least = Math.min(least, Math.max(...[0, 1, 2].map((k) => Math.abs((from.dots[i + k] ?? 0) - (to.dots[j + k] ?? 0)))));
        }
        if (least > 60) count++;
      }
      return count / (width * height);
    };
    return Math.max(lonely(a, b), lonely(b, a));
  }, [one.toString("base64"), other.toString("base64")]);

for (const { file, concept, step, size, theme } of CASES) {
  test(`the server draws what the browser shows: ${file}`, async ({ page }, { project }) => {
    test.skip(project.name !== size);
    const saved = readFileSync(new URL(file, FOLDER));
    const here = await painted(page, concept, step, theme === "dark" ? "dark" : "light");
    const share = await different(page, here, saved);
    // The step before is really another picture. If that isn't noticed, this test sees nothing
    const before = await different(page, await painted(page, concept, String(Number(step) - 1), theme === "dark" ? "dark" : "light"), saved);
    process.stdout.write(`${file}: ${(share * 1000).toFixed(2)} of 1000 dots differ, and ${(before * 1000).toFixed(2)} one step earlier\n`);
    expect(share).toBeLessThan(MOST);
    expect(before).toBeGreaterThan(MOST);
  });
}
