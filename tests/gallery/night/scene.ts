/** Real visuals of the player, each approach as a picture of its own, in the colours of Night. */
import { drawLabel, drawShape } from "../../../player/draw/parts.ts";
import { type El, el } from "../../../player/draw/element.ts";
import { change, toPage } from "../../../player/draw/page.ts";
import { type Theme, type ThemeName, THEMES } from "../../../player/draw/theme.ts";
import type { DrawingPlan, StepRecord } from "../../../player/formats/types.ts";
import { amount, arrange, sentence } from "../../../player/layout/arrange.ts";
import type { Box, Panel, Shape } from "../../../player/layout/shapes.ts";
import type { SizeName } from "../../../player/layout/sizes.ts";
import { type Film, filmOf } from "../../../player/play/film.ts";
import { MADE } from "../../draw/made.ts";
import { known } from "../concepts.ts";

export interface Shown {
  name: string;
  record: StepRecord;
}
export interface Visual {
  title: string;
  question: string;
  plan: DrawingPlan;
  shown: Shown[];
  papers: { authors: string; year: number; title: string }[];
}

const real = (id: string, question: string): Visual => ({ ...known(id), question });
const made = (id: keyof typeof MADE, title: string, names?: string[]): Visual => {
  const { plan, shown } = MADE[id]();
  return { title, question: "", plan, papers: [], shown: names ? shown.filter(({ name }) => names.includes(name)) : shown };
};

export const VISUALS = {
  route: real("route", "The shortest way from K to L."),
  word: { ...real("next-word", "Which word comes next?"), title: "The next word" },
  birds: { ...real("birds", "How do birds fly as one?"), title: "Birds in a flock" },
  sorting: made("sorting", "Sorting"),
  leader: made("leader", "Choosing a leader"),
  search: made("search", "Binary search"),
  memory: made("memory", "Making room"),
  words: made("words", "Two words apart"),
} satisfies Record<string, Visual>;

/** One approach of a visual, in a picture without words around it. */
export interface Figure {
  node: SVGElement;
  film: Film;
  /** Its name, its count such as "6 places checked", and its sentence, at a step. */
  said: (n: number) => { name: string; count: number; amount: string; sentence: string };
  show: (moment: number) => void;
  /** What of the plan's space the picture shows: left, top, width and height. */
  box: View;
  shapes: (moment: number) => Shape[];
}
export type View = Box;

export interface Paint {
  theme: Theme;
  /** Light around what is active or a result, without a filter, because those are slow on phones. */
  light?: number;
  /** Room around the parts. */
  margin?: number;
  /** Show exactly this, so that a picture stays where it is when its example changes. */
  box?: View;
  /** Arranged for a room beside the other approaches, so that its letters are larger for its size. */
  among?: boolean;
}

export const paint = (name: ThemeName, room: string, more: Partial<Theme> = {}): Theme => ({ ...THEMES[name], ...more, room, page: room });

/** Lines lie below what they join. */
const order = (shape: Shape) => (shape.type === "line" ? (shape.colour === "result" ? 1 : 0) : 2);

export function figure(visual: Visual, which: number, size: SizeName, { theme, light = 0, margin = 14, box: fixed, among = false }: Paint): Figure {
  const own = visual.shown[which] ?? visual.shown[0];
  if (!own) throw new Error("This visual has no approach.");
  const arranged = arrange(visual.plan, among ? visual.shown : [own], size);
  if (!arranged.ok) throw new Error(arranged.problems.join(" "));
  const film = { ...filmOf(arranged), steps: own.record.steps.length };
  const panelAt = (moment: number): Panel => {
    const panel = film.at(moment).panels[among ? which : 0];
    if (!panel) throw new Error("There is no picture.");
    return panel;
  };
  const box = fixed ?? around([1, Math.ceil(film.steps / 2), film.steps].map(panelAt), margin);
  const stroke = film.at(1).stroke;
  const draw = (panel: Panel): El => {
    const brush = { theme, stroke };
    const shapes = panel.shapes.toSorted((a, b) => order(a) - order(b));
    return el(
      "svg",
      { viewBox: `${box.x} ${box.y} ${box.width} ${box.height}`, "aria-hidden": "true" },
      ...(light && bright(shapes) <= 12 ? shapes.flatMap((shape) => glow(shape, theme, stroke, light)) : []),
      ...shapes.map((shape) => drawShape(shape, brush)),
      ...panel.labels.map((label) => drawLabel(label, brush)),
    );
  };
  let now = draw(panelAt(1));
  const node = toPage(now);
  return {
    node,
    film,
    said: (n) => {
      const { count } = panelAt(Math.min(n, film.steps));
      const at = Math.min(n, own.record.steps.length) - 1;
      return { name: own.name, count, amount: amount(visual.plan, own.record, count), sentence: sentence(visual.plan, own.record, at) };
    },
    box,
    shapes: (moment) => panelAt(Math.min(moment, film.steps)).shapes,
    show: (moment) => {
      const next = draw(panelAt(Math.min(moment, film.steps)));
      change(node, now, next);
      now = next;
    },
  };
}

/** Light around every bird of a flock would be fog. */
const bright = (shapes: Shape[]) => shapes.filter(({ type, colour }) => type !== "line" && (colour === "active" || colour === "result")).length;

/** The page has the two gradients, #light-active and #light-result. */
function glow(shape: Shape, theme: Theme, stroke: number, strength: number): El[] {
  if (shape.colour !== "active" && shape.colour !== "result") return [];
  const ink = theme.parts[shape.colour];
  if (shape.type === "line") return [3, 6, 10].map((wide) => el("path", { d: `M${shape.x1} ${shape.y1} L${shape.x2} ${shape.y2}`, stroke: ink, "stroke-width": stroke * wide, "stroke-linecap": "round", opacity: strength / wide, fill: "none" }));
  if (shape.type === "dot" || shape.type === "pointer") return [el("circle", { cx: shape.x, cy: shape.y, r: shape.r * 6, fill: `url(#light-${shape.colour})`, opacity: strength })];
  return [el("rect", { x: shape.x - 5, y: shape.y - 5, width: shape.width + 10, height: shape.height + 10, rx: 5, fill: ink, opacity: (strength / 9) * (shape.fade ?? 1) * (shape.along ?? 1) })];
}

function around(panels: Panel[], margin: number): View {
  const edges = panels.flatMap(({ shapes, labels }) => [
    ...shapes.map((shape) =>
      shape.type === "line" ? [Math.min(shape.x1, shape.x2), Math.min(shape.y1, shape.y2), Math.max(shape.x1, shape.x2), Math.max(shape.y1, shape.y2)]
      : "r" in shape ? [shape.x - shape.r, shape.y - shape.r, shape.x + shape.r, shape.y + shape.r]
      : [shape.x, shape.y, shape.x + shape.width, shape.y + shape.height]),
    ...labels.map(({ x, y, width, size }) => [x - 4, y - size, x + width + 4, y + size * 0.3]),
  ]);
  const side = (i: number, pick: (...all: number[]) => number) => pick(...edges.map((edge) => edge[i] ?? 0));
  const [left, top, right, bottom] = [side(0, Math.min), side(1, Math.min), side(2, Math.max), side(3, Math.max)];
  return { x: left - margin, y: top - margin, width: right - left + 2 * margin, height: bottom - top + 2 * margin };
}

export const html = (text: string): DocumentFragment => {
  const template = document.createElement("template");
  template.innerHTML = text;
  return template.content;
};
