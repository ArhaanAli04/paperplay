/**
 * Draws any step: a drawing plan, its records, the number of the step, a size and a theme go in, and a picture comes out.
 * It needs no browser, so the app and the server draw exactly the same.
 */
import type { DrawingPlan } from "../formats/types.ts";
import { arrange, type Shown } from "../layout/arrange.ts";
import type { Meaning, Picture, Shape } from "../layout/shapes.ts";
import type { SizeName } from "../layout/sizes.ts";
import { type El, el, write } from "./element.ts";
import { drawLabel, drawShape, words } from "./parts.ts";
import { type ThemeName, THEMES } from "./theme.ts";

export type Drawing = { ok: true; picture: El } | { ok: false; problems: string[] };

/** The plan and the records have to be checked before, each by itself and together. */
export function drawStep(plan: DrawingPlan, shown: Shown[], n: number, size: SizeName, theme: ThemeName): Drawing {
  const arranged = arrange(plan, shown, size);
  return arranged.ok ? { ok: true, picture: draw(arranged.at(n), theme) } : arranged;
}

/** Open boxes lie below what they hold, and lines below what they join. */
const layer = (shape: Shape) => (shape.type === "box" && shape.open ? 0 : shape.type === "line" ? 1 : 2);

const area = (shape: Shape) => (shape.type === "box" ? shape.width * shape.height : 0);

/** What matters most lies on top. */
const ORDER: Meaning[] = ["waiting", "rejected", "seen", "active", "result"];

export function draw(picture: Picture, themeName: ThemeName): El {
  const theme = THEMES[themeName];
  const brush = { theme, stroke: picture.stroke };
  const panels = picture.panels.map((panel): El => {
    const shapes = panel.shapes.toSorted((a, b) => layer(a) - layer(b) || (layer(a) > 0 ? ORDER.indexOf(a.colour) - ORDER.indexOf(b.colour) : area(b) - area(a)));
    return el(
      "g",
      { "data-approach": panel.approach, "data-step": panel.n, "data-count": panel.count, transform: `translate(${panel.x} ${panel.y})` },
      el("rect", { width: panel.width, height: panel.height, rx: 8, fill: theme.room }),
      ...shapes.map((shape) => drawShape(shape, { ...brush, allActive: everyone(panel.shapes, shape.type), nameless: !panel.labels.some(({ of }) => of === shape.id) })),
      ...panel.labels.map((label) => drawLabel(label, brush)),
    );
  });
  return el(
    "svg",
    { xmlns: "http://www.w3.org/2000/svg", viewBox: `0 0 ${picture.width} ${picture.height}`, width: picture.width, height: picture.height, role: "img", "aria-label": spoken(picture) },
    ...panels,
    ...picture.lines.map((one) => words(one, theme.soft)),
    ...picture.names.map((one) => words(one, theme.ink)),
    ...picture.numbers.map((one) => words(one, theme.number)),
    ...picture.sentences.map((one) => words(one, theme.ink)),
  );
}

function everyone(shapes: Shape[], type: Shape["type"]): boolean {
  const same = shapes.filter((shape) => shape.type === type);
  return same.length > 1 && same.every(({ colour }) => colour === "active");
}

/** What somebody hears who can't see the picture. */
const spoken = ({ lines, panels }: Picture) => [...lines.map(({ text }) => text), ...panels.map((panel) => panel.spoken)].join(" ");

/** The picture as an SVG file with its own ground, for the server and for sheets to look at. */
export function file(picture: El, theme: ThemeName, scale = 1): string {
  const { width = 0, height = 0, ...rest } = picture.attrs;
  const ground = el("rect", { width, height, fill: THEMES[theme].page });
  return `${write({ ...picture, attrs: { ...rest, width: Number(width) * scale, height: Number(height) * scale }, children: [ground, ...picture.children] })}\n`;
}
