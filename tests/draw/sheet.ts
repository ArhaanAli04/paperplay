/**
 * Writes sheets to look at:  node tests/draw/sheet.ts <folder>
 * Every part in every meaning, and each known and each made concept at their first, middle and last step, in light and dark.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { draw, file } from "../../player/draw/draw.ts";
import { type El, el } from "../../player/draw/element.ts";
import { words } from "../../player/draw/parts.ts";
import { type ThemeName, THEMES } from "../../player/draw/theme.ts";
import { widthOf } from "../../player/font/measure.ts";
import { arrange } from "../../player/layout/arrange.ts";
import { type SizeName, SIZES } from "../../player/layout/sizes.ts";
import { knownConcept } from "../layouts/examples.ts";
import { MADE } from "./made.ts";
import { everyPart } from "./parts.ts";

const folder = process.argv[2] ?? "";
mkdirSync(folder, { recursive: true });

/** The first step, the one in the middle, and the last. */
const moments = (steps: number) => [1, Math.ceil(steps / 2), steps];

const edges: Record<SizeName, number> = { phone: 16, laptop: 32 };

function save(name: string, size: SizeName, theme: ThemeName, height: number, inner: El[]): void {
  const picture = el("svg", { xmlns: "http://www.w3.org/2000/svg", viewBox: `0 0 ${size === "phone" ? 390 : 1366} ${height}`, width: size === "phone" ? 390 : 1366, height }, ...inner);
  writeFileSync(join(folder, `${name}-${size}-${theme}.svg`), file(picture, theme, size === "phone" ? 1080 / 390 : 1));
}

for (const size of ["phone", "laptop"] as const) {
  const edge = edges[size];
  for (const theme of ["light", "dark"] as const) {
    const { ink } = THEMES[theme];
    for (const half of ["small", "large"] as const) {
      const parts = everyPart(size, half);
      save(`parts-${half}`, size, theme, parts.height + 2 * edge, [el("g", { transform: `translate(${edge} ${edge})` }, draw(parts, theme))]);
    }
    const known = Object.fromEntries(["route", "next-word", "birds"].map((id) => [id, () => knownConcept(id)]));
    for (const [id, make] of Object.entries({ ...known, ...MADE })) {
      const { title, plan, shown } = make();
      const arranged = arrange(plan, shown, size);
      if (!arranged.ok) throw new Error(arranged.problems.join(" "));
      const large = Math.min(24, (24 * SIZES[size].width) / widthOf(title, 24, 600));
      const inner = [words({ text: title, x: edge, y: 42, size: large, weight: 600, width: 0 }, ink)];
      let y = 62;
      for (const [i, n] of moments(arranged.steps).entries()) {
        const picture = arranged.at(n);
        // The two plain lines are the same at every step
        const top = i === 0 ? 0 : (picture.names[0]?.y ?? 0) - 16;
        inner.push(words({ text: `${["Start", "Middle", "End"][i]}, step ${n}`, x: edge, y: y + 16, size: 14, weight: 600, width: 0 }, THEMES[theme].parts.result));
        const shownLines = { ...picture, lines: i === 0 ? picture.lines : [] };
        inner.push(el("g", { transform: `translate(${edge} ${y + 26 - top})` }, draw(shownLines, theme)));
        y += 26 + picture.height - top + 22;
      }
      save(id, size, theme, Math.ceil(y), inner);
    }
  }
}
