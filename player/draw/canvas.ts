/**
 * Paints a picture on a canvas. It gets the same elements as the page does, so there's one set of rules for how a part
 * looks. It's for pictures with hundreds of moving parts, where a page would have to look after every single one.
 */
import type { El } from "./element.ts";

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

/** "sharp" is how many dots of the screen make up one pixel of the picture. */
export function paint(canvas: HTMLCanvasElement, picture: El, sharp: number): void {
  const context = canvas.getContext("2d");
  if (!context) return;
  const [width, height] = [number(picture.attrs, "width"), number(picture.attrs, "height")];
  const [wide, high] = [Math.round(width * sharp), Math.round(height * sharp)];
  if (canvas.width !== wide || canvas.height !== high) Object.assign(canvas, { width: wide, height: high });
  context.setTransform(sharp, 0, 0, sharp, 0, 0);
  context.clearRect(0, 0, width, height);
  for (const child of picture.children) paintOne(context, child);
}

function paintOne(context: CanvasRenderingContext2D, one: El): void {
  const { attrs, tag, children } = one;
  if (attrs.opacity === 0) return;
  const own = attrs.opacity !== undefined || attrs.transform !== undefined;
  if (own) context.save();
  if (attrs.opacity !== undefined) context.globalAlpha *= number(attrs, "opacity");
  if (attrs.transform !== undefined) move(context, String(attrs.transform));
  if (tag === "g" || tag === "svg") for (const child of children) paintOne(context, child);
  else if (tag === "text") write(context, one);
  else form(context, one);
  if (own) context.restore();
}

/** The drawing only ever moves and turns, in this order: "translate(x y) rotate(angle)", or only the first. */
function move(context: CanvasRenderingContext2D, transform: string): void {
  const [start, gap, end] = [transform.indexOf("("), transform.indexOf(" "), transform.indexOf(")")];
  context.translate(Number(transform.slice(start + 1, gap)), Number(transform.slice(gap + 1, end)));
  const turn = transform.indexOf("rotate(", end);
  if (turn > 0) context.rotate((Number(transform.slice(turn + 7, -1)) * Math.PI) / 180);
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

function form(context: CanvasRenderingContext2D, one: El): void {
  const { attrs } = one;
  const path = outline(one);
  const fill = () => {
    if (attrs.fill === "none" || one.tag === "line") return;
    context.fillStyle = String(attrs.fill ?? "black");
    const alpha = context.globalAlpha;
    context.globalAlpha = alpha * number(attrs, "fill-opacity", 1);
    context.fill(path);
    context.globalAlpha = alpha;
  };
  const stroke = () => {
    if (!pen(context, attrs)) return;
    context.stroke(path);
  };
  for (const step of attrs["paint-order"] === "stroke" ? [stroke, fill] : [fill, stroke]) step();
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
