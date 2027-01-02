/**
 * Works out where everything goes, for a phone or a laptop. A drawing plan and its records go in, and out comes one
 * plain list of shapes and words for any step. If something doesn't fit, it says so instead of squeezing it.
 */
import { field, fill, type Json, names, show } from "../formats/check.ts";
import type { DrawingPlan, Facts, Part, StepRecord } from "../formats/types.ts";
import { DOWN, linesOf, UP, type Weight, widthOf } from "../font/measure.ts";
import { placeLabels } from "./labels.ts";
import { abreastFor, type Common, type Frame, type Link, type Node, placeAll } from "./places.ts";
import { type Look, looksOf } from "./looks.ts";
import { type Box, type Panel, type Picture, type Shape, tidy, type Word } from "./shapes.ts";
import { roomsFor, type Size, type SizeName, SIZES } from "./sizes.ts";

export interface Shown {
  name: string;
  record: StepRecord;
}

export type Arranged = { ok: true; /** The picture at step n. An approach that has finished stays at its last step. */ at: (n: number) => Picture; steps: number } | { ok: false; problems: string[] };

/** Parts may get smaller, down to this. */
const SCALES = [1, 0.85, 0.7, 0.55];
/** The space between two lines of text, for a size of 1. */
const LEADING = 1.35;

/** The plan and the records have to be checked before, each by itself and together. */
export function arrange(plan: DrawingPlan, shown: Shown[], sizeName: SizeName): Arranged {
  const size = SIZES[sizeName];
  const [usual, ...others] = roomsFor(size, plan.layout.type, shown.length);
  if (!usual) return { ok: false, problems: [`${shown.length} approaches can't be shown. Between one and four can`] };
  const frames = shown.map(({ record }) => framesOf(plan, record));
  const looks = shown.map(({ record }, i) => looksOf(plan, record, frames[i] ?? []));
  let [rooms, drawn] = [usual, drawAll(plan.layout.type, frames, { size, room: usual })];
  for (const other of others) {
    if (typeof drawn !== "string") break;
    [rooms, drawn] = [other, drawAll(plan.layout.type, frames, { size, room: other })];
  }
  const { top, height } = typeof drawn === "string" ? { top: 0, height: rooms.height } : used(drawn, rooms.height);
  const all = drawn;
  const words = wordsOf(plan, shown, size, { ...rooms, height });
  const problems = [...words.problems, ...(typeof all === "string" ? [all] : [])];
  if (problems.length > 0 || typeof all === "string") return { ok: false, problems: problems.map((problem) => `${size.on}: ${problem}.`) };
  return {
    ok: true,
    steps: Math.max(...shown.map(({ record }) => record.steps.length)),
    at: (n) => {
      const step = (i: number) => Math.min(Math.max(1, Math.round(n)), shown[i]?.record.steps.length ?? 1) - 1;
      const panels = shown.map(({ name, record }, i): Panel => ({ approach: record.approach, ...tell(plan, record, name, step(i)), ...(words.rooms[i] ?? NOWHERE), ...looking(raised(all[i]?.[step(i)] ?? { shapes: [], labels: [] }, top), looks[i]?.[step(i)]) }));
      return { width: size.width, height: words.height, stroke: size.stroke, lines: words.lines, panels, names: words.names, ...(words.side ? { side: words.side } : {}), ...words.at(step) };
    },
  };
}

/** Space above and below everything that is drawn. */
const AIR = 12;

/** A single row needs less height than a map. What stays empty at every step of every approach is taken away. */
function used(drawn: Drawn[][], height: number): { top: number; height: number } {
  let [low, high] = [height, 0];
  for (const { shapes, labels } of new Set(drawn.flat())) {
    for (const shape of shapes) {
      if (shape.type === "line") continue;
      const [start, end] = "r" in shape ? [shape.y - shape.r, shape.y + shape.r] : [shape.y, shape.y + shape.height];
      [low, high] = [Math.min(low, start), Math.max(high, end)];
    }
    for (const { y, size } of labels) [low, high] = [Math.min(low, y - size * UP), Math.max(high, y + size * DOWN)];
  }
  // Whole pixels, so that fields that touch each other still do
  const top = Math.floor(Math.max(0, low - AIR));
  return { top, height: Math.ceil(Math.min(height, high + AIR) - top) };
}

function raised({ shapes, labels }: Drawn, by: number): Drawn {
  if (by === 0) return { shapes, labels };
  const up = <T extends { y: number }>(one: T): T => Object.assign({}, one, { y: tidy(one.y - by) });
  return {
    shapes: shapes.map((shape) => (shape.type === "line" ? Object.assign({}, shape, { y1: tidy(shape.y1 - by), y2: tidy(shape.y2 - by) }) : up(shape))),
    labels: labels.map(up),
  };
}

/** The step in numbers and in words, for checks and for people who can't see the picture. */
function tell(plan: DrawingPlan, record: StepRecord, name: string, i: number): Pick<Panel, "n" | "count" | "spoken"> {
  const { n = 0, count = 0 } = record.steps[i] ?? {};
  return { n, count, spoken: `${name}: ${amount(plan, record, count)}. ${sentence(plan, record, i)}` };
}

/** Everything has a place now. This adds what each part means at this step. */
function looking({ shapes, labels }: Drawn, looks: Map<string, Look> | undefined): Drawn {
  const meaning = (shape: Shape) => looks?.get(shape.id)?.colour ?? shape.colour;
  const everyone = new Set(shapes.map(({ type }) => type).filter((type) => {
    const same = shapes.filter((shape) => shape.type === type);
    return same.length > 1 && same.every((shape) => meaning(shape) === "active");
  }));
  return {
    shapes: shapes.map((shape) => {
      const look = looks?.get(shape.id);
      return Object.assign({}, shape, look && { colour: look.colour, grown: look.grown }, everyone.has(shape.type) && { everyone: true });
    }),
    labels: labels.map((label) => Object.assign({}, label, { colour: looks?.get(label.of)?.colour ?? "waiting" })),
  };
}

const NOWHERE: Box = { x: 0, y: 0, width: 0, height: 0 };

// ---------------------------------------------------------------- what is there at each step

/** One moment for each step. Steps that don't change a list share the same one, so nothing is worked out twice. */
function framesOf(plan: DrawingPlan, record: StepRecord): Frame[] {
  const lists = new Map<string, Json[]>();
  let last: Frame | undefined;
  // Only words, since a number such as 3 could be a dot by chance
  const wanted = new Set(names(plan.problem).map((name) => field(record.example, name)).filter((value) => typeof value === "string"));
  return record.steps.map((step, i) => {
    let changed = i === 0;
    for (const { for: from } of plan.parts) {
      const [where, name = ""] = from.split(".");
      const source = where === "step" ? step.facts : i === 0 ? record.example : {};
      const list = Object.hasOwn(source, name) ? source[name] : undefined;
      if (!Array.isArray(list)) continue;
      lists.set(from, list);
      changed = true;
    }
    if (changed || !last) last = frameOf(plan, lists, wanted);
    return last;
  });
}

const TYPES = { dot: "dot", box: "box", bar: "bar", grid: "cell", label: "label", arrow: "pointer" } as const;

function frameOf(plan: DrawingPlan, lists: Map<string, Json[]>, wanted: Set<string>): Frame {
  const nodes: Node[] = [];
  const links: Link[] = [];
  for (const part of plan.parts) {
    for (const entry of lists.get(part.for) ?? []) {
      const text = (name: "id" | "from" | "to") => fill(part[name] ?? "", (one) => field(entry, one)) ?? "";
      const id = text("id");
      if (part.type === "line" || part.from !== undefined) links.push({ id, from: text("from"), to: text("to"), head: part.type === "arrow", values: valuesOf(part, entry) });
      else nodes.push(nodeOf(part, entry, id, wanted));
    }
  }
  return { nodes, links };
}

function nodeOf(part: Part, entry: Json, id: string, wanted: Set<string>): Node {
  const number = (text: string | undefined) => {
    const value = text === undefined ? undefined : field(entry, names(text)[0] ?? "");
    return typeof value === "number" ? value : 0;
  };
  const key = names(part.id).length === 1 ? show(field(entry, names(part.id)[0] ?? "")) : undefined;
  return {
    id,
    type: part.type === "line" ? "dot" : TYPES[part.type],
    values: valuesOf(part, entry),
    inside: part.inside === undefined ? undefined : fill(part.inside, (name) => field(entry, name)),
    key,
    text: part.label === undefined ? undefined : part.label.replaceAll(/\{([^{}]+)\}/g, (_, name: string) => written(field(entry, name))),
    at: part.x === undefined ? undefined : [number(part.x), number(part.y)],
    amount: number(part.size),
    turn: part.heading === undefined || part.heading === "movement" ? undefined : (number(part.heading) * 180) / Math.PI,
    moves: part.for.startsWith("step."),
    named: part.type === "dot" && key !== undefined && wanted.has(key),
  };
}

function valuesOf(part: Part, entry: Json): Facts {
  const wanted = [part.id, part.label, part.x, part.y, part.size, part.from, part.to, part.inside, part.heading].flatMap((text) => names(text ?? ""));
  return Object.fromEntries(wanted.map((name) => [name, field(entry, name) ?? null]));
}

/** A value as a person reads it: numbers with at most two places behind the point. */
export function written(value: Json | undefined): string {
  if (typeof value === "number") return String(Math.round(value * 100) / 100);
  return show(value) ?? (value === undefined || value === null ? "" : JSON.stringify(value));
}

// ---------------------------------------------------------------- shapes and labels

type Drawn = Pick<Panel, "shapes" | "labels">;
/** What a part looks like before any step has changed it. */
const PLAIN = { colour: "waiting", grown: false } as const;

/** Everything of every approach at one scale: the largest at which it all fits. Otherwise, what didn't fit at the smallest. */
function drawAll(layout: string, all: Frame[][], { size, room }: Pick<Common, "size" | "room">): Drawn[][] | string {
  const frames = [...new Set(all.flat())];
  if (frames.every(({ nodes }) => nodes.length === 0)) return "there is nothing to draw";
  // A box that holds something at any moment is always an open one
  const holders = new Set(frames.flatMap(({ nodes }) => nodes.flatMap(({ inside }) => inside ?? [])));
  let problem = "";
  for (const [scale, abreast] of SCALES.flatMap((one) => abreastFor(layout, frames).map((wide) => [one, wide] as const))) {
    const common: Common = { size, room, scale, frames, holders, abreast };
    const drawn = new Map<Frame, Drawn>();
    problem = "";
    for (const frame of frames) {
      const one = drawFrame(layout, frame, common);
      if (typeof one === "string") {
        problem = one;
        break;
      }
      drawn.set(frame, one);
    }
    if (problem === "") return all.map((steps) => steps.map((frame, n) => pointed(drawn.get(frame) ?? { shapes: [], labels: [] }, steps, n, drawn)));
  }
  return problem;
}

function drawFrame(layout: string, frame: Frame, common: Common): Drawn | string {
  const { size, room, scale, holders } = common;
  const placed = placeAll(layout, frame, common);
  if (!placed.ok) return placed.problem;
  const { boxes } = placed;
  const lines: Shape[] = [];
  for (const { id, from, to, head, values } of frame.links) {
    const [a, b] = [boxes.get(from), boxes.get(to)];
    if (from === to) return `"${id}" joins a part with itself`;
    if (!a || !b) continue;
    const back = head && frame.links.some((one) => one.head && one.from === to && one.to === from);
    lines.push({ id, ...PLAIN, values, type: "line", head, ...between(a, b, frame.nodes, from, to, back ? 3 : 0) });
  }
  const found = placeLabels(frame.nodes, boxes, lines, { layout, room, size, holders });
  if (!found.ok) return found.problem;
  const r = tidy(size.dot * scale);
  const solid = frame.nodes.flatMap(({ id, type, turn, values, inside }): Shape[] => {
    const [box, shown] = [boxes.get(id), { id, ...PLAIN, values, ...(inside === undefined ? {} : { inside }) }];
    if (!box || type === "label") return [];
    const middle = { x: tidy(box.x + box.width / 2), y: tidy(box.y + box.height / 2) };
    if (type === "dot") return [{ ...shown, type, ...middle, r }];
    if (type === "pointer") return [{ ...shown, type, ...middle, r, angle: tidy(turn ?? 0) }];
    const corner = { x: tidy(box.x), y: tidy(box.y), width: tidy(box.width), height: tidy(box.height) };
    return [type === "bar" ? { ...shown, type, grows: layout === "row" ? "up" : "right", ...corner } : type === "box" ? { ...shown, type, open: holders.has(id), ...corner } : { ...shown, type, ...corner }];
  });
  return { shapes: [...lines, ...solid], labels: found.labels };
}

/** From the edge of one part to the edge of the other. Two arrows between the same parts lie beside each other. */
function between(a: Box, b: Box, nodes: Node[], from: string, to: string, aside: number) {
  const [ax, ay, bx, by] = [a.x + a.width / 2, a.y + a.height / 2, b.x + b.width / 2, b.y + b.height / 2];
  const long = Math.hypot(bx - ax, by - ay) || 1;
  const [dx, dy] = [(bx - ax) / long, (by - ay) / long];
  const reach = (box: Box, id: string) => {
    const type = nodes.find((node) => node.id === id)?.type;
    if (type === "dot" || type === "pointer") return box.width / 2;
    return Math.min(dx === 0 ? Infinity : box.width / 2 / Math.abs(dx), dy === 0 ? Infinity : box.height / 2 / Math.abs(dy));
  };
  const [start, end] = [reach(a, from), Math.max(reach(a, from), long - reach(b, to))];
  return {
    x1: tidy(ax + dx * start - dy * aside),
    y1: tidy(ay + dy * start + dx * aside),
    x2: tidy(ax + dx * end - dy * aside),
    y2: tidy(ay + dy * end + dx * aside),
  };
}

/** Where the arrows of one moment are. A flock asks for this again and again, so it's worked out once. */
const spots = new WeakMap<Drawn, Map<string, { x: number; y: number }>>();

function spotsOf(drawn: Drawn | undefined): Map<string, { x: number; y: number }> {
  if (!drawn) return new Map();
  const found = spots.get(drawn) ?? new Map(drawn.shapes.flatMap((one) => (one.type === "pointer" ? [[one.id, one] as const] : [])));
  spots.set(drawn, found);
  return found;
}

/** How far apart the arrows of a whole record are, from side to side or from top to bottom. */
const spreads = new WeakMap<Map<Frame, Drawn>, number>();

function spread(all: Map<Frame, Drawn>): number {
  const known = spreads.get(all);
  if (known !== undefined) return known;
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const drawn of all.values()) for (const { x, y } of spotsOf(drawn).values()) [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
  const far = Math.max(right - left, bottom - top);
  spreads.set(all, far);
  return far;
}

/**
 * An arrow without an angle of its own points the way it moves: from where it was, or at first to where it goes next.
 * A jump over half of the picture is no movement. It's something that left on one side and came back on the other.
 */
function pointed(drawn: Drawn, steps: Frame[], n: number, all: Map<Frame, Drawn>): Drawn {
  const free = new Set(steps[n]?.nodes.flatMap(({ id, type, turn }) => (type === "pointer" && turn === undefined ? [id] : [])));
  if (free.size === 0) return drawn;
  const near = steps.map((_, i) => i).toSorted((a, b) => Math.abs(a - n - 0.5) - Math.abs(b - n - 0.5));
  const at = (i: number, id: string) => {
    const frame = steps[i];
    return frame && spotsOf(all.get(frame)).get(id);
  };
  const half = spread(all) / 2;
  const way = (id: string) => {
    // Step i is a move from i - 1 to i. The own step comes first, then the nearest others
    for (const i of [n, ...near]) {
      const [from, to] = [at(i - 1, id), at(i, id)];
      if (!from || !to) continue;
      const [dx, dy] = [to.x - from.x, to.y - from.y];
      if ((dx !== 0 || dy !== 0) && Math.abs(dx) <= half && Math.abs(dy) <= half) return tidy((Math.atan2(dy, dx) * 180) / Math.PI);
    }
    return 0;
  };
  return { ...drawn, shapes: drawn.shapes.map((shape) => (shape.type === "pointer" && free.has(shape.id) ? { ...shape, angle: way(shape.id) } : shape)) };
}

// ---------------------------------------------------------------- the words around the pictures

/** The two plain lines, the names, the numbers and the sentences. They keep their places from the first step to the last. */
function wordsOf(plan: DrawingPlan, shown: Shown[], size: Size, room: { columns: number; width: number; height: number }) {
  const { letters, gap, side } = size;
  const problems: string[] = [];
  const area = size.width - (side > 0 ? side + gap : 0);
  const write = (text: string, x: number, top: number, wide: number, letter: number, weight: Weight): Word[] => {
    const lines = linesOf(text, wide, letter, weight);
    if (!lines) problems.push(`a word in "${text}" is wider than ${Math.floor(wide)} pixels`);
    return (lines ?? []).map((line, i) => ({ text: line, x: tidy(x), y: tidy(top + i * letter * LEADING + letter * UP), width: tidy(widthOf(line, letter, weight)), size: letter, weight }));
  };

  const { problem, shapes } = linesAbout(plan, shown[0]?.record.example);
  const first = write(problem, 0, 0, size.width, letters.line, 400);
  const second = write(shapes, 0, high([first]), size.width, letters.line, 400);
  let top = high([first]) + high([second]) + gap;
  const start = top;

  const wide = room.columns * room.width + (room.columns - 1) * gap;
  const left = (i: number) => (area - wide) / 2 + (i % room.columns) * (room.width + gap);
  const numberOf = ({ record }: Shown, n: number) => amount(plan, record, record.steps[n]?.count ?? 0);
  const sentenceOf = ({ record }: Shown, n: number) => sentence(plan, record, n);
  const rows = Array.from({ length: Math.ceil(shown.length / room.columns) }, (_, i) => shown.slice(i * room.columns, (i + 1) * room.columns));
  const [rooms, named, numberTop, sentenceTop]: [Box[], Word[], number[], number[]] = [[], [], [], []];
  for (const [r, inRow] of rows.entries()) {
    const own = (i: number) => r * room.columns + i;
    const headings = inRow.map(({ name }, i) => write(name, left(own(i)), top, room.width, letters.name, 600));
    const below = top + high(headings) + 4;
    const numbers = inRow.map((one) => high(one.record.steps.map((_, n) => write(numberOf(one, n), 0, 0, room.width, letters.number, 600))));
    const sentences = side > 0 ? [0] : inRow.map((one) => high(one.record.steps.map((_, n) => write(sentenceOf(one, n), 0, 0, room.width, letters.sentence, 400))));
    const end = below + room.height + 6;
    for (const i of inRow.keys()) {
      rooms.push({ x: tidy(left(own(i))), y: tidy(below), width: room.width, height: room.height });
      numberTop.push(end);
      sentenceTop.push(end + Math.max(...numbers) + 2);
    }
    named.push(...headings.flat());
    top = end + Math.max(...numbers) + 2 + Math.max(...sentences) + (r < rows.length - 1 ? gap : 0);
  }
  let rest: Box | undefined;
  if (side > 0) {
    // The column at the side: each approach's name, and under it what it does right now
    let next = start;
    for (const [i, one] of shown.entries()) {
      const heading = write(one.name, size.width - side, next, side, letters.sentence, 600);
      named.push(...heading);
      sentenceTop[i] = next + high([heading]) + 2;
      next = (sentenceTop[i] ?? 0) + high(one.record.steps.map((_, n) => write(sentenceOf(one, n), 0, 0, side, letters.sentence, 400))) + gap * 0.75;
    }
    top = Math.max(top, next);
    rest = { x: size.width - side, y: tidy(next), width: side, height: tidy(top - next) };
  }
  return {
    problems: [...new Set(problems)],
    height: Math.ceil(top),
    lines: [...first, ...second],
    names: named,
    rooms,
    side: rest,
    at: (step: (i: number) => number) => ({
      numbers: shown.flatMap((one, i) => write(numberOf(one, step(i)), left(i), numberTop[i] ?? 0, room.width, letters.number, 600)),
      sentences: shown.flatMap((one, i) => write(sentenceOf(one, step(i)), side > 0 ? size.width - side : left(i), sentenceTop[i] ?? 0, side > 0 ? side : room.width, letters.sentence, 400)),
    }),
  };
}

/** The height of the highest of several texts. */
const high = (all: Word[][]) => Math.max(0, ...all.map((one) => one.length * (one[0]?.size ?? 0) * LEADING));

/** The one number, with what it counts: "1 place checked", "5 places checked", "95% lined up". */
export function amount(plan: DrawingPlan, record: StepRecord, count: number): string {
  const { one = "", many = "", percent = "" } = plan.number;
  if (record.units?.count === "percent") return `${written(count)}% ${percent}`;
  return `${written(count)} ${count === 1 ? one : many}`;
}

/** The two plain lines: what the question is, and what the parts stand for. */
export function linesAbout(plan: DrawingPlan, example: Facts = {}): { problem: string; shapes: string } {
  const known = (line: string) => line.replaceAll(/\{([^{}]+)\}/g, (_, name: string) => written(field(example, name)));
  return { problem: known(plan.problem), shapes: known(plan.shapes) };
}

/** What happens in one step. A percentage gets its sign, so that nobody takes it for an amount. If the plan has one too, or the word, it's still only said once. */
export function sentence(plan: DrawingPlan, record: StepRecord, n: number): string {
  const step = record.steps[n];
  if (!step) return "";
  const values: Record<string, Json> = { ...step.facts, n: step.n, count: step.count };
  return startsWell((plan.say[step.kind] ?? "").replaceAll(/\{([^{}]+)\}( ?%| percent\b)?/g, (_, name: string, sign = "") => `${written(values[name])}${record.units?.[name] === "percent" ? "%" : sign}`));
}

/** A sentence may begin with a word from the record, such as "bed". A short name, such as x, stays as it is. */
const startsWell = (text: string) => text.replace(/^[a-z]{2}[a-z]*(?=[ ,.]|$)/, (word) => word.charAt(0).toUpperCase() + word.slice(1));

