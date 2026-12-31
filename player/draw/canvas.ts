/**
 * Paints a picture on a canvas. It gets the same elements as the page does, so there's one set of rules for how a part
 * looks. It's for pictures with hundreds of moving parts, where a page would have to look after every single one.
 */
import type { El } from "./element.ts";
import { GRADIENTS } from "./light.ts";

type Attrs = El["attrs"];

const number = (attrs: Attrs, name: string, otherwise = 0) => Number(attrs[name] ?? otherwise);

/** The same few forms come up again and again, so each one is read once. */
const paths = new Map<string, Path2D>();

function pathOf(d: string): Path2D {
  const known = paths.get(d);
  if (known) return known;
  if (paths.size > 2000) paths.clear();
  const path = new Path2D(d);
  paths.set(d, path);
  return path;
}

/** Where a form goes, how it's turned, and how much of it can be seen. */
interface Place {
  cos: number;
  sin: number;
  x: number;
  y: number;
  alpha: number;
}

/** "sharp" is how many dots of the screen make up one pixel of the picture. */
export function paint(canvas: HTMLCanvasElement, picture: El, sharp: number): void {
  const context = canvas.getContext("2d");
  if (!context) return;
  const [width, height] = [number(picture.attrs, "width"), number(picture.attrs, "height")];
  const [wide, high] = [Math.round(width * sharp), Math.round(height * sharp)];
  if (canvas.width !== wide || canvas.height !== high) Object.assign(canvas, { width: wide, height: high });
  const start: Place = { cos: sharp, sin: 0, x: 0, y: 0, alpha: 1 };
  go(context, start);
  context.clearRect(0, 0, width, height);
  for (const child of picture.children) paintOne(context, child, start);
}

/** Straight to a place. With save and restore, hundreds of parts take almost half as long again. */
function go(context: CanvasRenderingContext2D, { cos, sin, x, y, alpha }: Place): void {
  context.setTransform(cos, sin, -sin, cos, x, y);
  context.globalAlpha = alpha;
}

function paintOne(context: CanvasRenderingContext2D, one: El, around: Place): void {
  const { attrs, tag, children } = one;
  if (attrs.opacity === 0) return;
  const place = attrs.opacity === undefined && attrs.transform === undefined ? around : placeOf(attrs, around);
  if (tag === "g" || tag === "svg") {
    for (const child of children) paintOne(context, child, place);
    return;
  }
  go(context, place);
  if (tag === "text") write(context, one);
  else form(context, one, place.alpha);
}

/** The drawing only ever moves and turns, in this order: "translate(x y) rotate(angle)", or only the first. */
function placeOf(attrs: Attrs, { cos, sin, x, y, alpha }: Place): Place {
  const seen = alpha * number(attrs, "opacity", 1);
  if (attrs.transform === undefined) return { cos, sin, x, y, alpha: seen };
  const transform = String(attrs.transform);
  const [start, gap, end] = [transform.indexOf("("), transform.indexOf(" "), transform.indexOf(")")];
  const [dx, dy] = [Number(transform.slice(start + 1, gap)), Number(transform.slice(gap + 1, end))];
  const turn = transform.indexOf("rotate(", end);
  const angle = turn > 0 ? (Number(transform.slice(turn + 7, -1)) * Math.PI) / 180 : 0;
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return { cos: cos * c - sin * s, sin: sin * c + cos * s, x: x + cos * dx - sin * dy, y: y + sin * dx + cos * dy, alpha: seen };
}

function outline({ tag, attrs }: El): Path2D {
  if (tag === "path") return pathOf(String(attrs.d));
  const path = new Path2D();
  if (tag === "circle") path.arc(number(attrs, "cx"), number(attrs, "cy"), number(attrs, "r"), 0, Math.PI * 2);
  else if (tag === "line") {
    path.moveTo(number(attrs, "x1"), number(attrs, "y1"));
    path.lineTo(number(attrs, "x2"), number(attrs, "y2"));
  } else {
    const [width, height] = [number(attrs, "width"), number(attrs, "height")];
    // A side of a form can't be rounder than half of its length
    if (width > 0 && height > 0) path.roundRect(number(attrs, "x"), number(attrs, "y"), width, height, Math.min(number(attrs, "rx"), width / 2, height / 2));
  }
  return path;
}

function form(context: CanvasRenderingContext2D, one: El, alpha: number): void {
  const { attrs } = one;
  const path = outline(one);
  const fill = () => {
    if (attrs.fill === "none" || one.tag === "line") return;
    context.fillStyle = light(context, attrs) ?? String(attrs.fill ?? "black");
    const share = number(attrs, "fill-opacity", 1);
    if (share < 1) context.globalAlpha = alpha * share;
    context.fill(path);
    if (share < 1) context.globalAlpha = alpha;
  };
  const stroke = () => {
    if (!pen(context, attrs)) return;
    context.stroke(path);
  };
  for (const step of attrs["paint-order"] === "stroke" ? [stroke, fill] : [fill, stroke]) step();
}

/** A page fills a round light with one of its own gradients. On a canvas, each one is made where it's needed. */
function light(context: CanvasRenderingContext2D, attrs: Attrs): CanvasGradient | undefined {
  const wanted = GRADIENTS.find(({ id }) => attrs.fill === `url(#${id})`);
  if (!wanted) return undefined;
  const [x, y] = [number(attrs, "cx"), number(attrs, "cy")];
  const made = context.createRadialGradient(x, y, 0, x, y, number(attrs, "r"));
  for (const [at, much] of wanted.stops) made.addColorStop(at, `${wanted.ink}${Math.round(much * 255).toString(16).padStart(2, "0")}`);
  return made;
}

const CAPS: Record<string, CanvasLineCap> = { round: "round" };
const JOINS: Record<string, CanvasLineJoin> = { round: "round" };

/** How a line is drawn. No, if there is none. */
function pen(context: CanvasRenderingContext2D, attrs: Attrs): boolean {
  if (attrs.stroke === undefined || attrs.stroke === "none") return false;
  context.strokeStyle = String(attrs.stroke);
  context.lineWidth = number(attrs, "stroke-width", 1);
  context.lineCap = CAPS[String(attrs["stroke-linecap"])] ?? "butt";
  context.lineJoin = JOINS[String(attrs["stroke-linejoin"])] ?? "miter";
  context.setLineDash(attrs["stroke-dasharray"] === undefined ? [] : String(attrs["stroke-dasharray"]).split(" ").map(Number));
  return true;
}

function write(context: CanvasRenderingContext2D, { attrs, text = "" }: El): void {
  context.font = `${attrs["font-weight"]} ${attrs["font-size"]}px ${attrs["font-family"]}`;
  const [x, y] = [number(attrs, "x"), number(attrs, "y")];
  if (pen(context, attrs)) context.strokeText(text, x, y);
  context.fillStyle = String(attrs.fill);
  context.fillText(text, x, y);
}
