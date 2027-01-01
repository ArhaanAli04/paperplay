/**
 * Is every part where the record puts it? What a place means depends on the layout: a map keeps its distances, a row keeps
 * its order, and whatever the method doesn't move stays where it is. The scale is measured in the pictures themselves, and
 * then every single part has to agree with it, at every step and in every approach.
 */
import type { DrawingPlan } from "../formats/types.ts";
import type { Box, Label, Panel, Shape } from "../layout/shapes.ts";
import { isLine, type Moment, type Wanted } from "./expected.ts";
import { endsOf, numberOf, type Say } from "./facts.ts";
import { boxOfLabel } from "./room.ts";

/** Pixels that rounding may cost. */
const ROUNDED = 0.75;
/** An arrow beside another one starts a little aside. */
const ASIDE = 4;

interface Point {
  x: number;
  y: number;
}

type Solid = Exclude<Shape, { type: "line" }>;

export const boxOf = (shape: Solid): Box => ("r" in shape ? { x: shape.x - shape.r, y: shape.y - shape.r, width: 2 * shape.r, height: 2 * shape.r } : shape);
const middle = ({ x, y, width, height }: Box): Point => ({ x: x + width / 2, y: y + height / 2 });

/** One approach at one step: what has to be there, and the box of everything that is there. */
export interface Scene {
  wanted: Moment;
  /** Two steps ago, and one. */
  earlier?: Moment | undefined;
  before?: Moment | undefined;
  after?: Moment | undefined;
  shapes: Map<string, Shape>;
  boxes: Map<string, Box>;
  labels: Map<string, Label>;
}

export function sceneOf(moments: Moment[], i: number, { shapes, labels }: Panel): Scene | undefined {
  const wanted = moments[i];
  if (!wanted) return undefined;
  const boxes = new Map([...labels.flatMap((label) => (label.stands === "alone" ? [[label.of, boxOfLabel(label)] as const] : [])), ...shapes.flatMap((shape) => (shape.type === "line" ? [] : [[shape.id, boxOf(shape)] as const]))]);
  return { wanted, earlier: moments[i - 2], before: moments[i - 1], after: moments[i + 1], shapes: new Map(shapes.map((one) => [one.id, one])), boxes, labels: new Map(labels.map((one) => [one.of, one])) };
}

/** A straight rule from the numbers of the record to pixels. */
interface Rule {
  scale: number;
  start: number;
}

const half = (all: number[]) => all.toSorted((a, b) => a - b)[Math.floor(all.length / 2)];

/** How many pixels one unit has. Most parts decide, so a single wrong one can't hide itself by bending the rule. */
function scaleOf(all: [number, number][]): number[] {
  const most = Math.max(...all.map(([value]) => value)) - Math.min(...all.map(([value]) => value));
  const shift = Math.max(1, Math.floor(all.length / 2));
  return [1, shift, shift + 1].flatMap((by) => all.flatMap(([value, pixel], i) => {
    const [other, there] = all[(i + by) % all.length] ?? [value, pixel];
    return Math.abs(other - value) > most / 8 ? [(there - pixel) / (other - value)] : [];
  }));
}

const startOf = (all: [number, number][], scale: number) => half(all.map(([value, pixel]) => pixel - value * scale)) ?? 0;

/** For pictures with very many steps, a part of them says enough about the scale. */
const ENOUGH = 3000;

/** Remembers what all pictures of one size have in common. */
export class Places {
  private readonly plan: DrawingPlan;
  private readonly samples: Record<"x" | "y" | "size" | "foot", [number, number][]> = { x: [], y: [], size: [], foot: [] };
  /** What is the same in most pictures, such as the place of something that nothing moves, and how often each was seen. */
  private readonly usual = new Map<string, Map<string, number>>();
  /** How far the parts ever get. */
  private readonly edges = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  private rules: { x: Rule; y: Rule; size: number; foot: number; half: number } | undefined;
  /** Lists that change push the others around, except where every part has a place for good. */
  private readonly still: boolean;

  constructor(plan: DrawingPlan) {
    this.plan = plan;
    const type = plan.layout.type;
    this.still = type === "circle" || type === "network" || plan.parts.every((part) => isLine(part) || part.inside !== undefined || part.for.startsWith("example."));
  }

  /** First, all pictures go through here. */
  measure(scene: Scene): void {
    const { wanted, boxes } = scene;
    for (const [what, { value }] of this.steady(scene)) {
      const seen = this.usual.get(what) ?? new Map<string, number>();
      seen.set(value.join(" "), (seen.get(value.join(" ")) ?? 0) + 1);
      this.usual.set(what, seen);
    }
    for (const one of wanted.parts.values()) {
      const box = boxes.get(one.id);
      if (!box || one.part.inside !== undefined) continue;
      const at = middle(box);
      const { left, right, top, bottom } = this.edges;
      Object.assign(this.edges, { left: Math.min(left, at.x), right: Math.max(right, at.x), top: Math.min(top, at.y), bottom: Math.max(bottom, at.y) });
      if (this.samples.x.length + this.samples.size.length > ENOUGH) continue;
      const [x, y, size] = [numberOf(one, "x"), numberOf(one, "y"), numberOf(one, "size")];
      if (x !== undefined && y !== undefined) {
        this.samples.x.push([x, at.x]);
        this.samples.y.push([y, at.y]);
      }
      if (one.part.type === "bar" && size !== undefined) {
        const lying = this.plan.layout.type === "column";
        this.samples.size.push([size, lying ? box.width : box.height]);
        this.samples.foot.push([0, lying ? box.x : box.y + box.height]);
      }
    }
  }

  /** Everything in a picture that has to be the same in all of them. */
  private *steady({ wanted, shapes, boxes, labels }: Scene): Generator<[string, { value: number[]; id: string; mistake: string }]> {
    const ring = this.plan.layout.type === "circle" || this.plan.layout.type === "network";
    for (const { id, part, changes } of wanted.parts.values()) {
      const [box, shape, label] = [boxes.get(id), shapes.get(id), labels.get(id)];
      if (!box) continue;
      const at = middle(box);
      const rests = ring || (this.still && !changes);
      const placed = part.x !== undefined && part.y !== undefined;
      if (rests && !placed && part.inside === undefined && part.type !== "bar") yield [`place ${id}`, { value: [at.x, at.y], id, mistake: `"${id}" isn't where it is at the other steps, and nothing in the record moves it` }];
      if (shape && "r" in shape) yield ["round", { value: [shape.r], id, mistake: `"${id}" is larger or smaller than the others` }];
      if (shape?.type === "cell" && part.inside === undefined) yield [`cell ${part.id}`, { value: [shape.width, shape.height], id, mistake: `"${id}" is larger or smaller than the others` }];
      if (label?.stands === "beside" && rests) yield [`name ${id} ${label.text}`, { value: [label.x - at.x, label.y - at.y], id, mistake: `the name "${label.text}" of "${id}" isn't where it is at the other steps` }];
      if (label?.stands === "inside" && shape?.type !== "bar") yield [`name in ${part.id} ${label.text}`, { value: [label.x - at.x, label.y - at.y], id, mistake: `the name "${label.text}" isn't where it has to be in "${id}"` }];
      // The name of a bar goes along with its end
      if (label && shape?.type === "bar") yield [`name of ${part.id} ${label.stands} ${label.text} ${shape.width} ${shape.height}`, { value: [label.x - at.x, label.y - at.y], id, mistake: `the name "${label.text}" isn't where it has to be at "${id}"` }];
    }
  }

  private ruled() {
    if (this.rules) return this.rules;
    const { x, y, size, foot } = this.samples;
    const [across, down] = [scaleOf(x), scaleOf(y)];
    // A map has one scale for both ways. A table has wide fields
    const both = this.plan.layout.type === "free" ? half([...across, ...down]) : undefined;
    const [sx, sy] = [both ?? half(across) ?? 0, both ?? half(down) ?? 0];
    const long = half(size.flatMap(([value, pixels]) => (value > 0 && pixels > 2 ? [pixels / value] : []))) ?? 0;
    this.rules = { x: { scale: sx, start: startOf(x, sx) }, y: { scale: sy, start: startOf(y, sy) }, size: long, foot: startOf(foot, 0), half: Math.max(this.edges.right - this.edges.left, this.edges.bottom - this.edges.top) / 2 };
    return this.rules;
  }

  /** Then all of them come once more, and each part has to be where it belongs. */
  check(scene: Scene, say: Say): void {
    const { wanted, boxes, shapes } = scene;
    const outer: [string, Point][] = [];
    for (const [what, { value, id, mistake }] of this.steady(scene)) {
      const most = [...(this.usual.get(what) ?? [])].reduce((a, b) => (b[1] > a[1] ? b : a), ["", 0]);
      const usual = most[0].split(" ").map(Number);
      if (value.some((one, i) => Math.abs(one - (usual[i] ?? 0)) > ROUNDED)) say(`steady ${what} ${id}`, mistake);
    }
    for (const one of wanted.parts.values()) {
      const shape = shapes.get(one.id);
      if (shape?.type === "line") {
        this.joins(one, shape, scene, say);
        continue;
      }
      const box = boxes.get(one.id);
      if (!box) continue;
      const at = middle(box);
      if (one.part.inside !== undefined) held(one, shape, at, boxes, say);
      else {
        outer.push([one.id, at]);
        this.placed(one, box, at, say);
      }
      if (shape?.type === "pointer") this.points(one, shape.angle, scene, say);
      if (shape?.type === "bar") this.long(one, shape, say);
    }
    this.inOrder(outer, say);
  }

  private placed(one: Wanted, box: Box, at: Point, say: Say): void {
    const [x, y] = [numberOf(one, "x"), numberOf(one, "y")];
    if (x !== undefined && y !== undefined) {
      const rules = this.ruled();
      const [dx, dy] = [at.x - (rules.x.start + x * rules.x.scale), at.y - (rules.y.start + y * rules.y.scale)];
      if (Math.hypot(dx, dy) > ROUNDED) say(`place ${one.id}`, `"${one.id}" is ${Math.round(Math.hypot(dx, dy) * 10) / 10} pixels away from where the record puts it`);
    }
    if (one.part.type !== "bar" && (box.width <= 0 || box.height <= 0)) say(`size ${one.id}`, `"${one.id}" has no size`);
  }

  /** In a row, a column and a grid without places of its own, the parts stand in the order of the record. */
  private inOrder(outer: [string, Point][], say: Say): void {
    const type = this.plan.layout.type;
    if (type !== "row" && type !== "column" && type !== "grid") return;
    if (type === "grid" && this.samples.x.length > 0) return;
    for (const [i, [id, at]] of outer.entries()) {
      const [before, last] = outer[i - 1] ?? [];
      if (!before || !last) continue;
      const later = type === "row" ? at.x > last.x : type === "column" ? at.y > last.y : at.y > last.y + 1 || (Math.abs(at.y - last.y) <= 1 && at.x > last.x);
      if (!later) say(`order ${id}`, `"${id}" has to come after "${before}"`);
    }
  }

  private long(one: Wanted, bar: Extract<Shape, { type: "bar" }>, say: Say): void {
    const [amount, rules, lying] = [numberOf(one, "size") ?? 0, this.ruled(), bar.grows === "right"];
    const [pixels, foot] = lying ? [bar.width, bar.x] : [bar.height, bar.y + bar.height];
    const right = amount === 0 ? 0 : Math.max(2, amount * rules.size);
    if (lying !== (this.plan.layout.type === "column")) say(`lies ${one.id}`, `the bar "${one.id}" lies the wrong way`);
    if (Math.abs(pixels - right) > ROUNDED) say(`long ${one.id}`, `the bar "${one.id}" is ${Math.round(pixels)} pixels long, and for ${amount} it has to be ${Math.round(right)}`);
    if (Math.abs(foot - rules.foot) > ROUNDED) say(`foot ${one.id}`, `the bar "${one.id}" doesn't start where the others do`);
  }

  private points(one: Wanted, angle: number, { earlier, before, after }: Scene, say: Say): void {
    const own = numberOf(one, "heading");
    if (own !== undefined) {
      if (Math.abs(turned(angle, (own * 180) / Math.PI)) > 1) say(`turn ${one.id}`, `"${one.id}" points to ${Math.round(angle)} degrees, and the record says ${Math.round((own * 180) / Math.PI)}`);
      return;
    }
    // It points the way it came. At first, and after a jump to the other side of the picture, it points the way it goes
    const [now, then, next] = [before, earlier, after].map((moment) => moment?.parts.get(one.id));
    const way = this.way(now, one) ?? this.way(one, next) ?? this.way(then, now);
    if (way && way !== "unclear" && Math.abs(turned(angle, way.angle)) > 1 + 2 / way.far) say(`turn ${one.id}`, `"${one.id}" points to ${Math.round(angle)} degrees, and it moves to ${Math.round(way.angle)}`);
  }

  /** The direction of one move in the record, if it is one. */
  private way(from: Wanted | undefined, to: Wanted | undefined): { angle: number; far: number } | "unclear" | undefined {
    if (!from || !to) return undefined;
    const rules = this.ruled();
    const [dx = 0, dy = 0] = (["x", "y"] as const).map((axis) => ((numberOf(to, axis) ?? 0) - (numberOf(from, axis) ?? 0)) * rules[axis].scale);
    const [far, most] = [Math.hypot(dx, dy), Math.max(Math.abs(dx), Math.abs(dy))];
    // Around half of the picture, nobody can tell a move from a jump
    if (Math.abs(most - rules.half) < rules.half / 4) return "unclear";
    return far < 0.05 || most > rules.half ? undefined : { angle: (Math.atan2(dy, dx) * 180) / Math.PI, far };
  }

  private joins(one: Wanted, line: Extract<Shape, { type: "line" }>, { shapes, boxes, wanted }: Scene, say: Say): void {
    const [from = "", to = ""] = endsOf(one);
    // Two that go back and forth between the same parts stand a little aside
    const back = [...shapes.keys()].some((id) => id !== one.id && turnsBack(wanted.parts.get(id), from, to));
    const loose = back ? ASIDE : ROUNDED;
    const long = Math.hypot(line.x2 - line.x1, line.y2 - line.y1);
    // Two that the method moves onto each other have nothing between them
    const meets = long < 1 && [from, to].some((id) => wanted.parts.get(id)?.changes);
    if (long < 1 && !meets) say(`short ${one.id}`, `"${one.id}" is too short to be seen`);
    for (const [id, x, y] of [[from, line.x1, line.y1], [to, line.x2, line.y2]] as const) {
      const [box, shape] = [boxes.get(id), shapes.get(id)];
      if (!box) say(`ends ${one.id}`, `"${one.id}" leads to "${id}", which isn't there`);
      else if (!meets && (offEdge({ x, y }, box, shape !== undefined && "r" in shape) > loose || besides(line, middle(box)) > loose)) say(`ends ${one.id}`, `"${one.id}" doesn't lead from "${from}" to "${to}"`);
    }
    const [a, b] = [boxes.get(from), boxes.get(to)];
    if (this.plan.layout.type === "tree" && a && b && middle(b).y <= middle(a).y) say(`below ${one.id}`, `"${to}" has to stand below "${from}"`);
  }

  /** At the end: whatever stands on a ring has the same distance from its middle. */
  ring(say: Say): void {
    if (this.plan.layout.type !== "circle") return;
    const all = [...this.usual].flatMap(([what, seen]): [string, Point][] => {
      const [x = 0, y = 0] = ([...seen.keys()][0] ?? "").split(" ").map(Number);
      return what.startsWith("place ") ? [[what.slice(6), { x, y }]] : [];
    });
    if (all.length < 3) return;
    const [x, y] = [all.reduce((sum, [, at]) => sum + at.x, 0) / all.length, all.reduce((sum, [, at]) => sum + at.y, 0) / all.length];
    const far = half(all.map(([, at]) => Math.hypot(at.x - x, at.y - y))) ?? 0;
    for (const [id, at] of all) if (Math.abs(Math.hypot(at.x - x, at.y - y) - far) > 2 * ROUNDED) say(`ring ${id}`, `"${id}" doesn't stand on the ring`);
  }
}

/** The smaller angle between two directions. */
const turned = (a: number, b: number) => ((((a - b) % 360) + 540) % 360) - 180;

/** How far a line goes past a point, if it went on for ever. */
const besides = ({ x1, y1, x2, y2 }: Extract<Shape, { type: "line" }>, { x, y }: Point) => {
  const far = Math.hypot(x2 - x1, y2 - y1);
  return far < 1 ? 0 : Math.abs((x2 - x1) * (y1 - y) - (x1 - x) * (y2 - y1)) / far;
};

/** From a point to the edge of a part, no matter on which side of it. */
function offEdge({ x, y }: Point, box: Box, round: boolean): number {
  const at = middle(box);
  if (round) return Math.abs(Math.hypot(x - at.x, y - at.y) - box.width / 2);
  const [dx, dy] = [Math.abs(x - at.x) - box.width / 2, Math.abs(y - at.y) - box.height / 2];
  return dx <= 0 && dy <= 0 ? Math.min(-dx, -dy) : Math.hypot(Math.max(0, dx), Math.max(0, dy));
}

function held(one: Wanted, shape: Shape | undefined, at: Point, boxes: Map<string, Box>, say: Say): void {
  const [holder = ""] = [holderOf(one)];
  const box = boxes.get(holder);
  if (!box || at.x < box.x || at.x > box.x + box.width || at.y < box.y || at.y > box.y + box.height) say(`inside ${one.id}`, `"${one.id}" isn't inside of "${holder}"`);
  if (shape && shape.inside !== holder) say(`inside ${one.id}`, `"${one.id}" isn't inside of "${holder}"`);
}

const holderOf = (one: Wanted) => endsOf({ ...one, part: { ...one.part, from: one.part.inside ?? "", to: "" } })[0];

/** Does a line lead back to where another one starts? */
function turnsBack(other: Wanted | undefined, from: string, to: string): boolean {
  if (!other || !isLine(other.part)) return false;
  const [start, end] = endsOf(other);
  return start === to && end === from;
}
