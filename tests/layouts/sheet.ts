/**
 * Writes sheets to look at:  node tests/layouts/sheet.ts <folder>
 * "layouts" has all seven beside each other. The three known concepts come with one to four pictures.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arrange, type Shown } from "../../player/layout/arrange.ts";
import type { DrawingPlan } from "../../player/formats/types.ts";
import { type SizeName, SIZES } from "../../player/layout/sizes.ts";
import { drawing, room, svg, word } from "./draw.ts";
import { exampleOf, knownConcept, LAYOUT_NAMES } from "./examples.ts";

const folder = process.argv[2] ?? "";
mkdirSync(folder, { recursive: true });

function pictureOf(plan: DrawingPlan, shown: Shown[], size: SizeName, step: number) {
  const arranged = arrange(plan, shown, size);
  if (!arranged.ok) throw new Error(arranged.problems.join(" "));
  return arranged.at(step);
}

const save = (name: string, size: SizeName, height: number, inner: string) =>
  writeFileSync(join(folder, `${name}-${size}.svg`), svg(size === "phone" ? 390 : 1366, height, inner, size === "phone" ? 2.77 : 1));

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
  let [inner, y] = [word({ text: "The seven layouts", x: edge, y: 40, size: 22, weight: 600 }), 62];
  const map = knownConcept("route");
  const cells = LAYOUT_NAMES.map((layout, i) => {
    const [title, use, count] = SEVEN[layout];
    // Dots at random places make a messy map, so the free places show the real one
    const { plan, record } = layout === "free" ? { plan: map.plan, record: map.shown[0]?.record } : exampleOf(layout, count, i + 3);
    if (!record) throw new Error(`There is no record for ${layout}.`);
    const [panel] = pictureOf(plan, Array.from({ length: columns }, () => ({ name: title, record })), size, 1).panels;
    if (!panel) throw new Error(`There is no picture for ${layout}.`);
    return { title, use, panel };
  });
  for (let first = 0; first < cells.length; first += columns) {
    const inRow = cells.slice(first, first + columns);
    for (const [i, { title, use, panel }] of inRow.entries()) {
      const x = edge + i * (panel.width + gap);
      inner += word({ text: title, x, y: y + 16, size: 15, weight: 600 }, "#1546d8") + word({ text: use, x, y: y + 34, size: 13, weight: 400 }, "#53615f") + room({ ...panel, x, y: y + 44 });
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
    let [inner, y] = ["", 0];
    for (const count of [2, 1, 3, 4]) {
      const picture = pictureOf(plan, [...shown, ...shown].slice(0, count), size, 21);
      inner += word({ text: title, x: edge, y: y + 36, size: 20, weight: 600 }, "#1546d8") + `<g transform="translate(${edge} ${y + 50})">${drawing(picture)}</g>`;
      y += picture.height + 76;
    }
    save(id, size, y, inner);
  }
}
