/**
 * Draws the parts. Every meaning has its own form as well as its own colour, so a picture
 * can be read without telling colours apart:
 *
 * |          | Dot                  | Line          | Arrow that shows a direction | Label that is a part itself |
 * | waiting  | hollow               | thin          | hollow                       | soft letters                |
 * | active   | full, with a ring    | long dashes   | full, with a ring            | a frame                     |
 * | seen     | full                 | medium        | full                         | underlined                  |
 * | result   | full, with an eye    | thick         | full, with a tail            | on a full ground            |
 * | rejected | hollow, crossed out  | short dashes  | hollow, with a line through  | struck through              |
 *
 * |          | Box, or a field of a table                | Bar                       |
 * | waiting  | thin edge                                 | hollow                    |
 * | active   | thick edge, tinted                        | full, with a frame around |
 * | seen     | tinted, with a thick lower edge           | full                      |
 * | result   | full, with light letters                  | full, with a light stripe |
 * | rejected | dashed edge, its name is struck through   | hollow, with dashes       |
 *
 * A box that holds other parts is never full, so that they can be seen. As a result, it has two edges.
 */
import { DOWN, UP } from "../font/measure.ts";
import { type Label, type Meaning, type Shape, tidy, type Word } from "../layout/shapes.ts";
import { GROUND, GROWN } from "../layout/sizes.ts";
import { type El, el } from "./element.ts";
import type { Theme } from "./theme.ts";

type Of<T extends Shape["type"]> = Extract<Shape, { type: T }>;

interface Brush {
  theme: Theme;
  /** How thick a plain line is. */
  stroke: number;
  /** It has no name that could be struck through. */
  nameless?: boolean;
}

export function drawShape(shape: Shape, brush: Brush): El {
  if (shape.type === "dot") return part(shape, dot(shape, brush));
  if (shape.type === "pointer") return part(shape, pointer(shape, brush));
  if (shape.type === "line") return part(shape, line(shape, brush));
  return part(shape, shape.type === "bar" ? bar(shape, brush) : box(shape, brush));
}

/** Every part says what it is and what it stands for, so that a check can read the picture without looking at it. */
function part({ id, type, colour, grown, values, fade }: Shape, drawn: (El | undefined)[]): El {
  const said = { "data-part": id, "data-type": type, "data-colour": colour, "data-grown": grown ? "yes" : undefined, "data-values": inWords(values) };
  return el("g", { ...said, opacity: seen(fade) }, ...drawn);
}

/** Values stay the same while their part moves, so they're written down once. */
const known = new WeakMap<object, string>();

function inWords(values: Shape["values"]): string {
  const text = known.get(values) ?? JSON.stringify(values);
  known.set(values, text);
  return text;
}

const seen = (fade: number | undefined) => (fade === undefined || fade >= 1 ? undefined : tidy(Math.max(0, fade)));

// ---------------------------------------------------------------- dots

function dot({ x, y, r, colour, grown, everyone }: Of<"dot">, { theme, stroke }: Brush): (El | undefined)[] {
  const [ink, size] = [theme.parts[colour], r * (grown ? GROWN : 1)];
  const circle = (radius: number, attrs: Record<string, string | number>) => el("circle", { cx: x, cy: y, r: tidy(radius), ...attrs });
  const hollow = circle(size * 0.82, { fill: theme.room, stroke: ink, "stroke-width": stroke });
  if (colour === "waiting") return [hollow];
  if (colour === "rejected") return [hollow, cross(x, y, size * 0.5, ink, stroke)];
  // The light edge keeps a dot apart from the lines that end at it
  const full = circle(size, { fill: ink, stroke: theme.room, "stroke-width": stroke * 0.8 });
  if (colour === "active" && !everyone) return [circle(r * GROWN, { fill: theme.room, stroke: ink, "stroke-width": stroke }), circle(r * 0.86, { fill: ink })];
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

function pointer({ x, y, r, angle, colour, grown, everyone }: Of<"pointer">, { theme, stroke }: Brush): (El | undefined)[] {
  const [ink, size] = [theme.parts[colour], r * (grown ? GROWN : 1)];
  const turned = { transform: `translate(${x} ${y}) rotate(${angle})`, "stroke-linejoin": "round" };
  if (colour === "waiting" || colour === "rejected") {
    return [el("path", { d: form(size * 0.95), ...turned, fill: theme.room, stroke: ink, "stroke-width": stroke * 0.8 }), colour === "rejected" ? slash(x, y, size, ink, stroke) : undefined];
  }
  // The light edge keeps arrows apart that lie on each other
  const full = el("path", { d: form(size * 1.1), ...turned, fill: ink, stroke: theme.room, "stroke-width": tidy(stroke * 0.8), "paint-order": "stroke" });
  if (colour === "active" && !everyone) return [el("circle", { cx: x, cy: y, r: tidy(r * GROWN), fill: "none", stroke: ink, "stroke-width": tidy(stroke * 0.5) }), full];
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

// ---------------------------------------------------------------- boxes and fields

function box(shape: Of<"box"> | Of<"cell">, { theme, stroke, nameless }: Brush): (El | undefined)[] {
  const { colour, grown, along = 1 } = shape;
  const [ink, round, open] = [theme.parts[colour], shape.type === "box" ? 5 : 0, shape.type === "box" && shape.open];
  // A box gets a little larger, and a field, which has neighbours, gets a thicker edge
  const more = grown && shape.type === "box" ? 1.5 : 0;
  const thick = stroke * ({ waiting: 0.8, active: 1.8, seen: 0.8, result: open ? 1.8 : 0.8, rejected: 0.8 }[colour] + (grown && shape.type === "cell" ? 0.8 : 0));
  const rect = (inset: number, attrs: Record<string, string | number | undefined>) => {
    const by = inset - more;
    const size = { width: tidy(Math.max(0, shape.width - 2 * by)), height: tidy(Math.max(0, shape.height - 2 * by)) };
    return el("rect", { x: tidy(shape.x + by), y: tidy(shape.y + by), ...size, rx: Math.max(0, round - inset) || undefined, ...attrs });
  };
  const edge = rect(thick / 2, { fill: "none", stroke: ink, "stroke-width": tidy(thick), "stroke-dasharray": colour === "rejected" ? `${tidy(stroke * 2)} ${tidy(stroke * 1.6)}` : undefined });
  const ground = rect(0, { fill: open ? theme.room : theme.page });
  // The colour of its meaning fills a box from below
  const share = Math.max(0, Math.min(1, along));
  const tall = (shape.height + 2 * more) * share;
  const filled = (opacity: number) => rect(0, { fill: ink, "fill-opacity": opacity === 1 ? undefined : opacity, y: tidy(shape.y + shape.height + more - tall), height: tidy(tall) });
  if (colour === "waiting" || colour === "rejected") return [ground, edge, colour === "rejected" && nameless ? cross(shape.x + shape.width / 2, shape.y + shape.height / 2, Math.min(shape.width, shape.height) * 0.25, ink, stroke) : undefined];
  if (colour === "active") return [ground, filled(0.16), edge];
  if (colour === "result") return open ? [ground, filled(0.12), edge, rect(thick + stroke, { fill: "none", stroke: ink, "stroke-width": tidy(stroke * 0.5) })] : [ground, filled(1), edge];
  const low = stroke * (shape.type === "cell" ? 1.4 : 2);
  const foot = el("rect", { x: tidy(shape.x - more), y: tidy(shape.y + shape.height + more - low), width: tidy(shape.width + 2 * more), height: tidy(low), rx: round > 0 ? stroke : undefined, fill: ink });
  return [ground, filled(open ? 0.1 : 0.26), edge, foot];
}

// ---------------------------------------------------------------- bars

function bar({ x, y, width, height, grows, colour, grown, along = 1 }: Of<"bar">, { theme, stroke }: Brush): (El | undefined)[] {
  const [ink, more, lying] = [theme.parts[colour], grown ? 1.5 : 0, grows === "right"];
  const share = Math.max(0, Math.min(1, along));
  const [long, thick] = [(lying ? width : height) * share, (lying ? height : width) + 2 * more];
  /** A piece of the bar, by its place along and across it. */
  const piece = (start: number, end: number, side: number, attrs: Record<string, string | number | undefined>) => {
    const [size, deep] = [Math.max(0, end - start), Math.max(0, thick - 2 * side)];
    const place = lying ? { x: x + start, y: y - more + side, width: size, height: deep } : { x: x - more + side, y: y + height - end, width: deep, height: size };
    return el("rect", { x: tidy(place.x), y: tidy(place.y), width: tidy(place.width), height: tidy(place.height), rx: tidy(Math.min(3, size / 2, deep / 2)), ...attrs });
  };
  // Nothing has no bar, only the line where it would start
  if (long === 0) return [piece(0, stroke, 0, { fill: ink })];
  if (colour === "waiting" || colour === "rejected") {
    const inset = Math.min(stroke * 0.4, long / 2);
    return [piece(inset, long - inset, stroke * 0.4, { fill: theme.page, stroke: ink, "stroke-width": tidy(stroke * 0.8), "stroke-dasharray": colour === "rejected" ? `${tidy(stroke * 2)} ${tidy(stroke * 1.6)}` : undefined })];
  }
  const full = piece(0, long, 0, { fill: ink });
  // The light ground of the frame keeps two bars apart that slide past each other
  if (colour === "active") return [piece(-stroke * 1.6, long + stroke * 1.6, -stroke * 1.6, { fill: theme.room, stroke: ink, "stroke-width": tidy(stroke * 0.8) }), full];
  return colour === "result" && long > stroke * 6 ? [full, piece(stroke * 2, long - stroke * 2, thick / 2 - stroke * 0.7, { fill: theme.room })] : [full];
}

// ---------------------------------------------------------------- words

/** Text is always text. The width of its letters is known, so the browser may not round it. */
export function words({ text, x, y, size, weight }: Word, fill: string, attrs: Record<string, string | number | undefined> = {}): El {
  return { ...el("text", { x, y, "font-family": "Inter, system-ui, sans-serif", "font-size": size, "font-weight": weight, "text-rendering": "geometricPrecision", fill, ...attrs }), text };
}

/** The name of a part, or a part that is only text. The light edge keeps it readable where it crosses a line. */
export function drawLabel(label: Label, { theme, stroke }: Brush): El {
  const { of, colour, stands, named, fade, x, y, width, size } = label;
  const edge = { stroke: theme.room, "stroke-width": tidy(size * 0.28), "stroke-linejoin": "round", "paint-order": "stroke" };
  // The line through a rejected name has no light edge, or it would hide the letters
  const through = (at: number, paint: string) => el("path", { d: `M${tidy(x - 1)} ${tidy(at)} L${tidy(x + width + 1)} ${tidy(at)}`, stroke: paint, "stroke-width": stroke, fill: "none" });
  const off = colour === "rejected";
  const said = { "data-label": of, "data-colour": colour, opacity: seen(fade) };
  if (stands === "inside") return el("g", said, words(label, colour === "result" ? theme.page : off ? theme.soft : theme.ink), off ? through(y - size * 0.34, theme.soft) : undefined);
  const [aside, above] = GROUND;
  const ground = { x: tidy(x - aside), y: tidy(y - size * UP - above), width: tidy(width + 2 * aside), height: tidy(size * (UP + DOWN) + 2 * above), rx: 3 };
  if (named) return el("g", said, el("rect", { ...ground, fill: off ? theme.soft : theme.ink }), words(label, theme.room), off ? through(y - size * 0.34, theme.room) : undefined);
  if (stands === "beside") return el("g", said, words(label, off ? theme.soft : theme.ink, edge), off ? through(y - size * 0.34, theme.soft) : undefined);

  const ink = theme.parts[colour];
  if (colour === "active") return el("g", said, el("rect", { ...ground, fill: theme.room, stroke: ink, "stroke-width": stroke }), words(label, theme.ink));
  if (colour === "result") return el("g", said, el("rect", { ...ground, fill: ink }), words(label, theme.room));
  const rule = colour === "seen" ? through(y + size * 0.22, ink) : off ? through(y - size * 0.34, ink) : undefined;
  return el("g", said, words(label, colour === "seen" ? theme.ink : theme.soft, edge), rule);
}
