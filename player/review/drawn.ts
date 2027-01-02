/**
 * Reads the finished drawing back. The list says what has to be drawn and where. This looks at the circles, lines, paths
 * and letters that really came out: is everything there, at its place, in the colour of its meaning, and not covered?
 */
import type { El } from "../draw/element.ts";
import type { Theme } from "../draw/theme.ts";
import type { Box, Label, Meaning, Panel, Picture, Shape, Word } from "../layout/shapes.ts";
import type { Say } from "./facts.ts";
import { boxOf } from "./places.ts";

const num = (value: string | number | undefined) => Number(value ?? 0);

/** How parts looked so far, and what they meant. Two that look the same can't mean something different. */
export type Looks = Map<string, Meaning>;

/** What is drawn for one picture at one step. "say" gets the number of the approach, or nothing if it's about the whole. */
export function checkDrawing(drawing: El, picture: Picture, theme: Theme, looks: Looks, say: (approach: number | undefined) => Say): void {
  const panels = drawing.children.filter(({ tag }) => tag === "g");
  const whole = say(undefined);
  if (panels.length !== picture.panels.length) whole("pictures", `${panels.length} pictures are drawn, and there have to be ${picture.panels.length}`);
  for (const [i, panel] of picture.panels.entries()) {
    const drawn = panels[i];
    if (drawn) checkPanel(drawn, panel, theme, looks, say(i));
  }
  const around = drawing.children.filter(({ tag }) => tag === "text");
  const words = [...picture.lines, ...picture.names, ...picture.numbers, ...picture.sentences];
  for (const word of words) {
    const own = around.find((one) => one.text === word.text && near(one, word));
    if (!own) whole(`text ${word.text}`, `the text "${word.text}" isn't drawn at its place`);
    else if (hides(own, theme)) whole(`text ${word.text}`, `the text "${word.text}" can't be seen`);
  }
  if (around.length > words.length) whole("more text", "there is a text that isn't in the list");
}

const near = ({ attrs }: El, { x, y, size }: Word) => Math.abs(num(attrs.x) - x) < 0.5 && Math.abs(num(attrs.y) - y) < 0.5 && num(attrs["font-size"]) === size;

/** Faded, or in the colour of the ground it stands on. */
const hides = ({ attrs }: El, theme: Theme, ground?: string) => (attrs.opacity !== undefined && num(attrs.opacity) < 0.9) || attrs.fill === (ground ?? theme.page) || (ground === undefined && attrs.fill === theme.room);

function checkPanel(drawn: El, panel: Panel, theme: Theme, looks: Looks, say: Say): void {
  const [dx, dy] = placeOf(drawn);
  if (Math.hypot(dx - panel.x, dy - panel.y) > 0.5) say("panel", "the whole picture is drawn at another place");
  if (num(drawn.attrs["data-step"]) !== panel.n || num(drawn.attrs["data-count"]) !== panel.count) say("panel step", "another step is drawn");
  const groups = drawn.children.filter(({ tag }) => tag === "g");
  const [parts, names] = [groups.filter(({ attrs }) => attrs["data-part"] !== undefined), groups.filter(({ attrs }) => attrs["data-label"] !== undefined)];
  if (parts.length > panel.shapes.length || names.length > panel.labels.length || drawn.children.length !== groups.length + 1) say("more", "there is something in the drawing that isn't in the list");
  const order = new Map(parts.map(({ attrs }, i) => [String(attrs["data-part"]), i]));
  for (const shape of panel.shapes) {
    const own = parts[order.get(shape.id) ?? -1];
    if (own) checkShape(own, shape, theme, looks, say);
    else say(`drawn ${shape.id}`, `"${shape.id}" isn't drawn`);
  }
  covered(panel, order, say);
  for (const label of panel.labels) {
    const own = names.find(({ attrs }) => attrs["data-label"] === label.of);
    if (own) checkLabel(own, label, theme, say);
    else say(`drawn name ${label.of}`, `the name "${label.text}" isn't drawn`);
  }
  // Names come last, so that nothing is ever painted over them
  if (names.length > 0 && drawn.children.slice(-names.length).some(({ attrs }) => attrs["data-label"] === undefined)) say("names first", "something is painted over the names");
}

function checkShape(own: El, shape: Shape, theme: Theme, looks: Looks, say: Say): void {
  const { id, colour } = shape;
  if (own.attrs["data-colour"] !== colour || own.attrs["data-type"] !== shape.type) say(`drawn as ${id}`, `"${id}" is drawn as another part or in another meaning`);
  const forms = own.children;
  if (own.attrs.opacity !== undefined && num(own.attrs.opacity) < 0.9) say(`drawn ${id}`, `"${id}" is so faint that nobody sees it`);
  else if (forms.length === 0) say(`drawn ${id}`, `"${id}" isn't drawn`);
  else {
    if (!forms.some(({ attrs }) => attrs.fill === theme.parts[colour] || attrs.stroke === theme.parts[colour])) say(`ink ${id}`, `"${id}" isn't painted in the colour of "${colour}"`);
    const look = [shape.type, ...forms.map(({ tag, attrs }) => `${tag} ${attrs.fill} ${attrs["fill-opacity"]} ${attrs.stroke} ${attrs["stroke-dasharray"]}`)].join(", ");
    const known = looks.get(look) ?? colour;
    looks.set(look, known);
    // A bar of no length is only the line where it would start
    if (known !== colour && !(shape.type === "bar" && Math.min(shape.width, shape.height) === 0)) say(`look ${id}`, `"${id}" means "${colour}", and it looks like something that means "${known}"`);
    const [is, has] = [boundsOf(forms), shape.type === "line" ? ends(shape) : boxOf(shape)];
    const loose = shape.type === "line" ? 7 : "r" in shape ? Math.max(4, shape.r * (shape.grown ? 1 : 0.7)) : 4;
    const edges = [is.x - has.x, is.y - has.y, is.x + is.width - has.x - has.width, is.y + is.height - has.y - has.height];
    if (edges.some((off) => Math.abs(off) > loose)) say(`drawn at ${id}`, `"${id}" is drawn at another place, or in another size`);
  }
}

const ends = ({ x1, y1, x2, y2 }: Extract<Shape, { type: "line" }>): Box => ({ x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) });

function checkLabel(own: El, label: Label, theme: Theme, say: Say): void {
  const text = own.children.find(({ tag }) => tag === "text");
  const ground = own.children.find(({ tag }) => tag === "rect");
  if (!text || text.text !== label.text || !near(text, label)) say(`drawn name ${label.of}`, `the name "${label.text}" isn't drawn at its place`);
  else if ((own.attrs.opacity !== undefined && num(own.attrs.opacity) < 0.9) || hides(text, theme, ground ? String(ground.attrs.fill) : label.stands === "inside" ? "none" : undefined)) say(`drawn name ${label.of}`, `the name "${label.text}" can't be seen`);
}

/** Whatever is painted later lies on top. Only an open box may have others in it, and those have to come after it. */
function covered({ shapes }: Panel, order: Map<string, number>, say: Say): void {
  const at = ({ id }: Shape) => order.get(id) ?? -1;
  const solid = shapes.flatMap((shape) => (shape.type === "line" ? [] : [{ shape, box: boxOf(shape) }]));
  for (const { shape, box } of solid) {
    if (shape.type !== "box" || !shape.open) continue;
    for (const { shape: other } of solid) if (other.inside === shape.id && at(other) < at(shape)) say(`covers ${other.id}`, `"${other.id}" is hidden behind "${shape.id}"`);
    for (const { shape: other, box: there } of solid) {
      const within = there.x >= box.x && there.y >= box.y && there.x + there.width <= box.x + box.width && there.y + there.height <= box.y + box.height;
      if (other !== shape && other.inside === undefined && within && at(other) < at(shape)) say(`covers ${other.id}`, `"${other.id}" is hidden behind "${shape.id}"`);
    }
  }
}

// ---------------------------------------------------------------- where a form is

/** How far a form is moved and turned. */
function placeOf({ attrs }: El): [number, number, number] {
  const text = String(attrs.transform ?? "");
  const [, x = "0", y = "0"] = /translate\((-?[\d.]+) (-?[\d.]+)\)/.exec(text) ?? [];
  return [Number(x), Number(y), Number(/rotate\((-?[\d.]+)\)/.exec(text)?.[1] ?? 0)];
}

/** The box around some forms, without the thickness of their edges. */
function boundsOf(forms: El[]): Box {
  const points = forms.flatMap(pointsOf);
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

function pointsOf(form: El): [number, number][] {
  const { tag, attrs } = form;
  const [dx, dy, turn] = placeOf(form);
  if (tag === "circle") return [[num(attrs.cx) - num(attrs.r), num(attrs.cy) - num(attrs.r)], [num(attrs.cx) + num(attrs.r), num(attrs.cy) + num(attrs.r)]];
  if (tag === "rect") return [[num(attrs.x), num(attrs.y)], [num(attrs.x) + num(attrs.width), num(attrs.y) + num(attrs.height)]];
  if (tag === "line") return [[num(attrs.x1), num(attrs.y1)], [num(attrs.x2), num(attrs.y2)]];
  if (tag !== "path") return [];
  const angle = (turn * Math.PI) / 180;
  return [...String(attrs.d).matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(([, a = "0", b = "0"]) => {
    const [x, y] = [Number(a), Number(b)];
    return [dx + x * Math.cos(angle) - y * Math.sin(angle), dy + x * Math.sin(angle) + y * Math.cos(angle)];
  });
}
