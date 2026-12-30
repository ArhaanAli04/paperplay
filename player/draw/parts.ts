/**
 * Draws the parts: dots, lines, arrows and labels. Every meaning has its own form as well as its own colour, so a picture
 * can be read without telling colours apart:
 *
 * |          | Dot                  | Line          | Arrow that shows a direction | Label that is a part itself |
 * | waiting  | hollow               | thin          | hollow                       | soft letters                |
 * | active   | full, with a ring    | long dashes   | full, with a ring            | a frame                     |
 * | seen     | full                 | medium        | full                         | underlined                  |
 * | result   | full, with an eye    | thick         | full, with a tail            | on a full ground            |
 * | rejected | hollow, crossed out  | short dashes  | hollow, with a line through  | struck through              |
 */
import { DOWN, UP } from "../font/measure.ts";
import { type Label, type Meaning, type Shape, tidy, type Word } from "../layout/shapes.ts";
import { GROWN } from "../layout/sizes.ts";
import { type El, el } from "./element.ts";
import type { Theme } from "./theme.ts";

type Of<T extends Shape["type"]> = Extract<Shape, { type: T }>;

interface Brush {
  theme: Theme;
  /** How thick a plain line is. */
  stroke: number;
  /** Every dot or every arrow is active at once. Then a ring around each one would tell nobody anything. */
  allActive?: boolean;
}

/** Undefined for parts that have no drawing yet. Boxes, bars and grids follow on Day 10. */
export function drawShape(shape: Shape, brush: Brush): El | undefined {
  if (shape.type === "dot") return part(shape, dot(shape, brush));
  if (shape.type === "pointer") return part(shape, pointer(shape, brush));
  if (shape.type === "line") return part(shape, line(shape, brush));
  return undefined;
}

/** Every part says what it is and what it stands for, so that a check can read the picture without looking at it. */
function part({ id, type, colour, grown, values, fade }: Shape, drawn: (El | undefined)[]): El {
  const said = { "data-part": id, "data-type": type, "data-colour": colour, "data-grown": grown ? "yes" : undefined, "data-values": JSON.stringify(values) };
  return el("g", { ...said, opacity: seen(fade) }, ...drawn);
}

const seen = (fade: number | undefined) => (fade === undefined || fade >= 1 ? undefined : tidy(Math.max(0, fade)));

// ---------------------------------------------------------------- dots

function dot({ x, y, r, colour, grown }: Of<"dot">, { theme, stroke, allActive }: Brush): (El | undefined)[] {
  const [ink, size] = [theme.parts[colour], r * (grown ? GROWN : 1)];
  const circle = (radius: number, attrs: Record<string, string | number>) => el("circle", { cx: x, cy: y, r: tidy(radius), ...attrs });
  const hollow = circle(size * 0.82, { fill: theme.room, stroke: ink, "stroke-width": stroke });
  if (colour === "waiting") return [hollow];
  if (colour === "rejected") return [hollow, cross(x, y, size * 0.5, ink, stroke)];
  // The light edge keeps a dot apart from the lines that end at it
  const full = circle(size, { fill: ink, stroke: theme.room, "stroke-width": stroke * 0.8 });
  if (colour === "active" && !allActive) return [circle(r * GROWN, { fill: theme.room, stroke: ink, "stroke-width": stroke }), circle(r * 0.86, { fill: ink })];
  return colour === "result" ? [full, circle(size * 0.36, { fill: theme.room })] : [full];
}

function cross(x: number, y: number, arm: number, ink: string, stroke: number): El {
  const [a, b] = [tidy(-arm), tidy(arm)];
  return el("path", { d: `M${a} ${a} L${b} ${b} M${a} ${b} L${b} ${a}`, transform: `translate(${x} ${y})`, stroke: ink, "stroke-width": stroke, "stroke-linecap": "round", fill: "none" });
}

// ---------------------------------------------------------------- arrows that show a direction

/** Straight up, so that it's never part of the arrow's own form. */
const slash = (x: number, y: number, arm: number, ink: string, stroke: number) => el("path", { d: `M0 ${tidy(-arm)} L0 ${tidy(arm)}`, transform: `translate(${x} ${y})`, stroke: ink, "stroke-width": stroke, "stroke-linecap": "round", fill: "none" });

const form = (scale: number) => `M${tidy(scale)} 0 L${tidy(-0.8 * scale)} ${tidy(0.72 * scale)} L${tidy(-0.4 * scale)} 0 L${tidy(-0.8 * scale)} ${tidy(-0.72 * scale)} Z`;

function pointer({ x, y, r, angle, colour, grown }: Of<"pointer">, { theme, stroke, allActive }: Brush): (El | undefined)[] {
  const [ink, size] = [theme.parts[colour], r * (grown ? GROWN : 1)];
  const turned = { transform: `translate(${x} ${y}) rotate(${angle})`, "stroke-linejoin": "round" };
  if (colour === "waiting" || colour === "rejected") {
    return [el("path", { d: form(size * 0.95), ...turned, fill: theme.room, stroke: ink, "stroke-width": stroke * 0.8 }), colour === "rejected" ? slash(x, y, size, ink, stroke) : undefined];
  }
  // The light edge keeps arrows apart that lie on each other
  const full = el("path", { d: form(size * 1.1), ...turned, fill: ink, stroke: theme.room, "stroke-width": tidy(stroke * 0.8), "paint-order": "stroke" });
  if (colour === "active" && !allActive) return [el("circle", { cx: x, cy: y, r: tidy(r * GROWN), fill: "none", stroke: ink, "stroke-width": tidy(stroke * 0.5) }), full];
  const tail = el("path", { d: `M${tidy(-0.4 * size)} 0 L${tidy(-1.5 * size)} 0`, ...turned, fill: "none", stroke: ink, "stroke-width": tidy(stroke * 1.1), "stroke-linecap": "round" });
  return colour === "result" ? [tail, full] : [full];
}

// ---------------------------------------------------------------- lines, and arrows from one part to another

const THICK: Record<Meaning, number> = { waiting: 1, active: 2, seen: 2, result: 3.4, rejected: 1 };

function line({ x1, y1, x2, y2, head, colour, grown, along = 1 }: Of<"line">, { theme, stroke }: Brush): (El | undefined)[] {
  const long = Math.hypot(x2 - x1, y2 - y1) * Math.max(0, Math.min(1, along));
  if (long === 0) return [];
  const [ink, thick] = [theme.parts[colour], stroke * THICK[colour] * (grown ? GROWN : 1)];
  const angle = Math.atan2(y2 - y1, x2 - x1);
  // The head travels with the end of the line, and the line stops inside it
  const size = head ? Math.min(long, stroke * 3.6 + thick * 1.5) : 0;
  const at = (distance: number) => [tidy(x1 + Math.cos(angle) * distance), tidy(y1 + Math.sin(angle) * distance)] as const;
  const [[ex, ey], [tx, ty]] = [at(long - size * 0.7), at(long)];
  const dashes = colour === "active" ? `${tidy(stroke * 5)} ${tidy(stroke * 3.4)}` : colour === "rejected" ? `${tidy(stroke * 1.2)} ${tidy(stroke * 2.6)}` : undefined;
  return [
    el("line", { x1, y1, x2: ex, y2: ey, stroke: ink, "stroke-width": tidy(thick), "stroke-linecap": "round", "stroke-dasharray": dashes }),
    head
      ? el("path", { d: `M0 0 L${tidy(-size)} ${tidy(size * 0.5)} L${tidy(-size)} ${tidy(-size * 0.5)} Z`, transform: `translate(${tx} ${ty}) rotate(${tidy((angle * 180) / Math.PI)})`, fill: ink, stroke: ink, "stroke-width": tidy(stroke * 0.5), "stroke-linejoin": "round" })
      : undefined,
  ];
}

// ---------------------------------------------------------------- words

/** Text is always text. The width of its letters is known, so the browser may not round it. */
export function words({ text, x, y, size, weight }: Word, fill: string, attrs: Record<string, string | number | undefined> = {}): El {
  return { ...el("text", { x, y, "font-family": "Inter, system-ui, sans-serif", "font-size": size, "font-weight": weight, "text-rendering": "geometricPrecision", fill, ...attrs }), text };
}

/** The name of a part, or a part that is only text. The light edge keeps it readable where it crosses a line. */
export function drawLabel(label: Label, { theme, stroke }: Brush): El {
  const { of, colour, alone, fade, x, y, width, size } = label;
  const edge = { stroke: theme.room, "stroke-width": tidy(size * 0.28), "stroke-linejoin": "round", "paint-order": "stroke" };
  // The line through a rejected name has no light edge, or it would hide the letters
  const through = (at: number, paint: string) => el("path", { d: `M${tidy(x - 1)} ${tidy(at)} L${tidy(x + width + 1)} ${tidy(at)}`, stroke: paint, "stroke-width": stroke, fill: "none" });
  const off = colour === "rejected";
  const said = { "data-label": of, "data-colour": colour, opacity: seen(fade) };
  if (!alone) return el("g", said, words(label, off ? theme.soft : theme.ink, edge), off ? through(y - size * 0.34, theme.soft) : undefined);

  const ink = theme.parts[colour];
  const ground = { x: tidy(x - 4), y: tidy(y - size * UP - 1), width: tidy(width + 8), height: tidy(size * (UP + DOWN) + 2), rx: 3 };
  if (colour === "active") return el("g", said, el("rect", { ...ground, fill: theme.room, stroke: ink, "stroke-width": stroke }), words(label, theme.ink));
  if (colour === "result") return el("g", said, el("rect", { ...ground, fill: ink }), words(label, theme.room));
  const rule = colour === "seen" ? through(y + size * 0.22, ink) : off ? through(y - size * 0.34, ink) : undefined;
  return el("g", said, words(label, colour === "seen" ? theme.ink : theme.soft, edge), rule);
}
