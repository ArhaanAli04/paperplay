/**
 * Writes sheets to look at:  node tests/layouts/sheet.ts <folder>
 * "layouts" has all seven beside each other. The three known concepts come with one to four pictures.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { draw, file } from "../../player/draw/draw.ts";
import { type El, el } from "../../player/draw/element.ts";
import { words } from "../../player/draw/parts.ts";
import { THEMES } from "../../player/draw/theme.ts";
import type { DrawingPlan } from "../../player/formats/types.ts";
import { arrange, type Shown } from "../../player/layout/arrange.ts";
import { type SizeName, SIZES } from "../../player/layout/sizes.ts";
import { exampleOf, knownConcept, LAYOUT_NAMES } from "./examples.ts";

const folder = process.argv[2] ?? "";
mkdirSync(folder, { recursive: true });
const { ink, soft, parts } = THEMES.light;

function pictureOf(plan: DrawingPlan, shown: Shown[], size: SizeName, step: number) {
  const arranged = arrange(plan, shown, size);
  if (!arranged.ok) throw new Error(arranged.problems.join(" "));
  return arranged.at(step);
}

const text = (line: string, x: number, y: number, size: number, weight: 400 | 600, colour: string) => words({ text: line, x, y, size, weight, width: 0 }, colour);
const moved = (x: number, y: number, inner: El) => el("g", { transform: `translate(${x} ${y})` }, inner);

function save(name: string, size: SizeName, height: number, inner: El[]): void {
  const width = size === "phone" ? 390 : 1366;
  const picture = el("svg", { xmlns: "http://www.w3.org/2000/svg", viewBox: `0 0 ${width} ${height}`, width, height }, ...inner);
  writeFileSync(join(folder, `${name}-${size}.svg`), file(picture, "light", size === "phone" ? 1080 / 390 : 1));
}

const SEVEN = {
  free: ["Free places", "maps, birds", 11],
  row: ["Row", "a list to sort", 6],
  column: ["Column", "chances, amounts", 7],
  grid: ["Grid", "boards, tables", 12],
  tree: ["Tree", "choices, steps", 7],
  circle: ["Circle", "rings, rounds", 8],
  network: ["Network", "friends, links", 9],
} as const;

/** One picture of each layout, two beside each other on the phone and four on the laptop. */
function layouts(size: SizeName): void {
  const [edge, columns] = size === "phone" ? [16, 2] : [32, 4];
  const { gap } = SIZES[size];
  const inner = [text("The seven layouts", edge, 40, 22, 600, ink)];
  let y = 62;
  const map = knownConcept("route");
  const cells = LAYOUT_NAMES.map((layout, i) => {
    const [title, use, count] = SEVEN[layout];
    // Dots at random places make a messy map, so the free places show the real one
    const { plan, record } = layout === "free" ? { plan: map.plan, record: map.shown[0]?.record } : exampleOf(layout, count, i + 3);
    if (!record) throw new Error(`There is no record for ${layout}.`);
    const picture = pictureOf(plan, Array.from({ length: columns }, () => ({ name: title, record })), size, 3);
    const [panel] = picture.panels;
    if (!panel) throw new Error(`There is no picture for ${layout}.`);
    const alone = { ...picture, panels: [{ ...panel, x: 0, y: 0 }], lines: [], names: [], numbers: [], sentences: [] };
    return { title, use, panel, drawn: draw(alone, "light") };
  });
  for (let first = 0; first < cells.length; first += columns) {
    const inRow = cells.slice(first, first + columns);
    for (const [i, { title, use, panel, drawn }] of inRow.entries()) {
      const x = edge + i * (panel.width + gap);
      inner.push(text(title, x, y + 16, 15, 600, parts.result), text(use, x, y + 34, 13, 400, soft), moved(x, y + 44, drawn));
    }
    y += 44 + Math.max(...inRow.map(({ panel }) => panel.height)) + 26;
  }
  save("layouts", size, y, inner);
}

for (const size of ["phone", "laptop"] as const) {
  layouts(size);
  const edge = size === "phone" ? 16 : 32;
  for (const id of ["route", "next-word", "birds"]) {
    const { title, plan, shown } = knownConcept(id);
    const inner: El[] = [];
    let y = 0;
    for (const count of [2, 1, 3, 4]) {
      const picture = pictureOf(plan, [...shown, ...shown].slice(0, count), size, 21);
      inner.push(text(title, edge, y + 36, 20, 600, parts.result), moved(edge, y + 50, draw(picture, "light")));
      y += picture.height + 76;
    }
    save(id, size, y, inner);
  }
}
