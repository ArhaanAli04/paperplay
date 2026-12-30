/**
 * The seven layouts. Each one takes everything that has to be in a room, and gives a place to each part, or says what
 * doesn't fit. None of them uses chance: the same parts always get the same places.
 */
import { widthOf } from "../font/measure.ts";
import type { Facts } from "../formats/types.ts";
import { type Box, crosses, meet } from "./shapes.ts";
import type { Size } from "./sizes.ts";

export interface Node {
  id: string;
  type: "dot" | "pointer" | "box" | "cell" | "bar" | "label";
  text: string | undefined;
  /** The fields of its entry that the drawing plan uses. */
  values: Facts;
  /** The one value that its id is made of. A path such as {route} finds it by that. */
  key: string | undefined;
  /** Only in the layout "free": where it is, in the units of the example. */
  at: [number, number] | undefined;
  /** Only for a bar: how much it stands for. */
  amount: number;
  /** Only for an arrow that shows a direction of its own, in degrees. */
  turn: number | undefined;
  /** Moving things may touch each other, because the method really moves them there. */
  moves: boolean;
}

export interface Link {
  id: string;
  from: string;
  to: string;
  head: boolean;
  values: Facts;
}

/** What a picture shows at one moment. */
export interface Frame {
  nodes: Node[];
  links: Link[];
}

/** Everything that all moments and all approaches have in common, so that nothing jumps and all pictures can be compared. */
export interface Common {
  size: Size;
  room: { width: number; height: number };
  /** Parts get smaller when there's little room. Letters never do. */
  scale: number;
  frames: Frame[];
}

export type Placed = { ok: true; boxes: Map<string, Box> } | { ok: false; problem: string };
const no = (problem: string): Placed => ({ ok: false, problem });

/** The space between two parts, and between a part and the edge. */
const GAP = 4;
const EDGE = 8;

export const LAYOUTS: Record<string, (frame: Frame, common: Common) => Placed> = { free, row, column, grid, tree, circle, network };

// ---------------------------------------------------------------- how large is a part?

const textWidth = (node: Node, { size }: Common) => (node.text === undefined ? 0 : widthOf(node.text, size.letters.label, 600));
const textHeight = ({ size }: Common) => size.letters.label * 1.25;

/** Boxes are all equally large, so that none looks more important than another. */
function extent(node: Node, common: Common): { width: number; height: number } {
  const { size, scale, frames } = common;
  if (node.type === "dot" || node.type === "pointer") return { width: 2 * size.dot * scale, height: 2 * size.dot * scale };
  if (node.type === "label") return { width: textWidth(node, common) + 8, height: textHeight(common) + 2 };
  const words = frames.flatMap(({ nodes }) => nodes.filter(({ type }) => type === node.type).map((one) => textWidth(one, common)));
  const height = textHeight(common) + 12 * scale;
  return { width: Math.max(...words) > 0 ? Math.max(18 * scale, Math.max(...words) + 12 * scale) : height, height };
}

/** A part together with its label, which stands below it or beside it. The text of a box is inside. */
function withLabel(node: Node, common: Common, side: "below" | "beside"): { width: number; height: number } {
  const { width, height } = extent(node, common);
  if (node.text === undefined || (node.type !== "dot" && node.type !== "pointer")) return { width, height };
  const [long, high] = [textWidth(node, common), textHeight(common)];
  return side === "below" ? { width: Math.max(width, long), height: height + GAP + high } : { width: width + GAP + long, height: Math.max(height, high) };
}

function largest(common: Common, side: "below" | "beside"): { width: number; height: number } {
  const all = common.frames.flatMap(({ nodes }) => nodes.map((node) => withLabel(node, common, side)));
  return { width: Math.max(...all.map((one) => one.width)), height: Math.max(...all.map((one) => one.height)) };
}

const most = ({ frames }: Common) => Math.max(...frames.map(({ nodes }) => nodes.length));
const around = (x: number, y: number, { width, height }: { width: number; height: number }): Box => ({ x: x - width / 2, y: y - height / 2, width, height });
const middle = ({ x, y, width, height }: Box): [number, number] => [x + width / 2, y + height / 2];

// ---------------------------------------------------------------- row, column and grid

function row(frame: Frame, common: Common): Placed {
  const { room } = common;
  const count = most(common);
  if (hasBars(common)) return bars(frame, common, "up");
  const { width, height } = largest(common, "below");
  const need = count * width + (count - 1) * GAP + 2 * EDGE;
  if (need > room.width) return no(`${count} parts in a row need ${Math.ceil(need)} pixels, and there are ${room.width}`);
  const step = Math.min((room.width - 2 * EDGE + GAP) / count, Math.max(width * 1.8, width + 24));
  const left = room.width / 2 - ((count - 1) * step) / 2;
  const top = room.height / 2 - height / 2;
  return places(frame, common, (_, i, own) => [left + i * step, top + own.height / 2]);
}

function column(frame: Frame, common: Common): Placed {
  const { room } = common;
  const count = most(common);
  if (hasBars(common)) return bars(frame, common, "right");
  const { width, height } = largest(common, "beside");
  const need = count * height + (count - 1) * GAP + 2 * EDGE;
  if (need > room.height) return no(`${count} parts in a column need ${Math.ceil(need)} pixels, and there are ${room.height}`);
  if (width + 2 * EDGE > room.width) return no(`the widest part of the column needs ${Math.ceil(width + 2 * EDGE)} pixels, and there are ${room.width}`);
  const step = Math.min((room.height - 2 * EDGE + GAP) / count, Math.max(height * 1.6, height + 12));
  const top = room.height / 2 - ((count - 1) * step) / 2;
  const left = room.width / 2 - width / 2;
  // Dots stand below each other with their labels beside them. Everything else is in the middle
  return places(frame, common, (node, i, own) => [node.type === "dot" || node.type === "pointer" ? left + own.width / 2 : room.width / 2, top + i * step]);
}

function grid(frame: Frame, common: Common): Placed {
  const { room } = common;
  const count = most(common);
  if (hasBars(common)) return no('bars need the layout "row" or "column"');
  const { width, height } = largest(common, "below");
  const choices = Array.from({ length: count }, (_, i) => i + 1)
    .map((columns) => ({ columns, rows: Math.ceil(count / columns) }))
    .filter(({ columns, rows }) => columns * (width + GAP) - GAP + 2 * EDGE <= room.width && rows * (height + GAP) - GAP + 2 * EDGE <= room.height)
    .map(({ columns, rows }) => {
      const [wide, high] = [(room.width - 2 * EDGE) / columns, (room.height - 2 * EDGE) / rows];
      // Few empty places, and about as wide as high
      return { columns, rows, cost: (columns * rows - count) / count + Math.abs(Math.log(columns / rows)) + Math.abs(Math.log(wide / high)) / 4 };
    });
  const [best] = choices.toSorted((a, b) => a.cost - b.cost || a.columns - b.columns);
  if (!best) return no(`${count} parts of ${Math.ceil(width)} by ${Math.ceil(height)} pixels don't fit in a grid`);
  const across = Math.min((room.width - 2 * EDGE + GAP) / best.columns, width * 1.6 + 8);
  const down = Math.min((room.height - 2 * EDGE + GAP) / best.rows, height * 1.6 + 8);
  const left = room.width / 2 - ((best.columns - 1) * across) / 2;
  const top = room.height / 2 - ((best.rows - 1) * down) / 2 - height / 2;
  return places(frame, common, (_, i, own) => [left + (i % best.columns) * across, top + Math.floor(i / best.columns) * down + own.height / 2]);
}

function places(frame: Frame, common: Common, middleOf: (node: Node, i: number, own: { width: number; height: number }) => [number, number]): Placed {
  return {
    ok: true,
    boxes: new Map(
      frame.nodes.map((node, i) => {
        const own = extent(node, common);
        return [node.id, around(...middleOf(node, i, own), own)];
      }),
    ),
  };
}

const hasBars = ({ frames }: Common) => frames.some(({ nodes }) => nodes.some(({ type }) => type === "bar"));

/** Bars share one scale in every picture, so that the same length always means the same amount. */
function bars(frame: Frame, common: Common, grows: "right" | "up"): Placed {
  const { room, frames } = common;
  const all = frames.flatMap(({ nodes }) => nodes);
  if (all.some(({ type }) => type !== "bar")) return no("bars can't stand in one row or column with other parts");
  if (all.some(({ amount }) => amount < 0)) return no("a bar can't show an amount below zero");
  const count = most(common);
  const highest = Math.max(...all.map(({ amount }) => amount), 0) || 1;
  const words = Math.max(...all.map((node) => textWidth(node, common)));
  const high = all.some(({ text }) => text !== undefined) ? textHeight(common) : 0;
  const lying = grows === "right";
  const step = Math.min(((lying ? room.height : room.width) - 2 * EDGE) / count, lying ? 34 : Math.max(words + 24, 56));
  const need = lying ? Math.max(high, 6) + 2 : Math.max(words, 6) + GAP;
  if (step < need) return no(`${count} bars need ${Math.ceil(need * count + 2 * EDGE)} pixels, and there are ${lying ? room.height : room.width}`);
  const start = lying ? EDGE + (words > 0 ? words + 2 * GAP : 0) : EDGE;
  const long = (lying ? room.width - start : room.height - (high > 0 ? high + GAP : 0) - EDGE) - EDGE;
  if (long < 40) return no(`the labels leave only ${Math.max(0, Math.floor(long))} pixels for the bars`);
  const thick = step * 0.72;
  const first = (lying ? room.height : room.width) / 2 - (count * step) / 2;
  const boxes = frame.nodes.map(({ id, amount }, i): [string, Box] => {
    const own = amount === 0 ? 0 : Math.max(2, (amount / highest) * long);
    const side = first + i * step + (step - thick) / 2;
    return [id, lying ? { x: start, y: side, width: own, height: thick } : { x: side, y: EDGE + long - own, width: thick, height: own }];
  });
  return { ok: true, boxes: new Map(boxes) };
}

// ---------------------------------------------------------------- free positions

function free(frame: Frame, common: Common): Placed {
  const { room, frames } = common;
  const all = frames.flatMap(({ nodes }) => nodes);
  if (hasBars(common)) return no('bars need the layout "row" or "column"');
  const range = (axis: 0 | 1) => {
    const values = all.map(({ at }) => at?.[axis] ?? 0);
    return [Math.min(...values), Math.max(...values)] as const;
  };
  const [[x0, x1], [y0, y1]] = [range(0), range(1)];
  const widest = Math.max(...all.map((node) => extent(node, common).width));
  const highest = Math.max(...all.map((node) => extent(node, common).height));
  const [wide, high] = [room.width - widest - 2 * EDGE, room.height - highest - 2 * EDGE];
  if (wide <= 0 || high <= 0) return no("the largest part is larger than the picture");
  // One scale for both directions, or a map would be squeezed
  const scale = Math.min(x1 > x0 ? wide / (x1 - x0) : Infinity, y1 > y0 ? high / (y1 - y0) : Infinity);
  const place = (value: number, low: number, end: number, long: number) => long / 2 + (Number.isFinite(scale) ? (value - (low + end) / 2) * scale : 0);
  const placed = places(frame, common, ({ at }) => [place(at?.[0] ?? 0, x0, x1, room.width), place(at?.[1] ?? 0, y0, y1, room.height)]);
  return apart(frame, placed);
}

/** Parts that stand still may not lie on each other. */
function apart(frame: Frame, placed: Placed): Placed {
  if (!placed.ok) return placed;
  const still = frame.nodes.filter(({ moves }) => !moves).flatMap(({ id }) => [[id, placed.boxes.get(id)] as const]);
  for (const [i, [id, box]] of still.entries()) {
    const other = still.slice(i + 1).find(([, one]) => box && one && meet(box, one, 1));
    if (other) return no(`"${id}" and "${other[0]}" lie on each other`);
  }
  return placed;
}

// ---------------------------------------------------------------- tree

function tree(frame: Frame, common: Common): Placed {
  const { room } = common;
  if (hasBars(common)) return no('bars need the layout "row" or "column"');
  const children = new Map(frame.nodes.map(({ id }) => [id, [] as string[]]));
  const parents = new Map<string, string>();
  for (const { from, to } of frame.links) {
    if (parents.has(to) && parents.get(to) !== from) return no(`this isn't a tree, because two lines lead to "${to}"`);
    if (!parents.has(to)) children.get(from)?.push(to);
    parents.set(to, from);
  }
  // Every part gets a column. A part with others below it stands in the middle above them
  const columns = new Map<string, number>();
  const levels = new Map<string, number>();
  let next = 0;
  const visit = (id: string, level: number): number => {
    levels.set(id, level);
    const below = (children.get(id) ?? []).map((child) => visit(child, level + 1));
    const own = below.length > 0 ? ((below[0] ?? 0) + (below.at(-1) ?? 0)) / 2 : next++;
    columns.set(id, own);
    return own;
  };
  for (const { id } of frame.nodes) if (!parents.has(id)) visit(id, 0);
  if (columns.size < frame.nodes.length) return no("this isn't a tree, because its lines go round in a circle");

  const { width, height } = largest(common, "below");
  const deep = Math.max(0, ...levels.values()) + 1;
  const need = { width: next * width + (next - 1) * GAP + 2 * EDGE, height: deep * height + (deep - 1) * 10 + 2 * EDGE };
  if (need.width > room.width) return no(`a tree that is ${next} parts wide needs ${Math.ceil(need.width)} pixels, and there are ${room.width}`);
  if (need.height > room.height) return no(`a tree with ${deep} levels needs ${Math.ceil(need.height)} pixels, and there are ${room.height}`);
  const across = Math.min((room.width - 2 * EDGE + GAP) / next, width * 2 + 24);
  const down = Math.min((room.height - 2 * EDGE + 10) / deep, height * 2 + 40);
  const left = room.width / 2 - ((next - 1) * across) / 2;
  const top = room.height / 2 - ((deep - 1) * down) / 2 - height / 2;
  return places(frame, common, ({ id }, _, own) => [left + (columns.get(id) ?? 0) * across, top + (levels.get(id) ?? 0) * down + own.height / 2]);
}

// ---------------------------------------------------------------- circle and network

/** Everything that is there at any moment, so that a part keeps its place when others come and go. */
function everything({ frames }: Common): Frame {
  const nodes = new Map(frames.flatMap((frame) => frame.nodes.map((node) => [node.id, node])));
  const links = new Map(frames.flatMap((frame) => frame.links.map((link) => [`${link.from} ${link.to}`, link])));
  return { nodes: [...nodes.values()], links: [...links.values()] };
}

function onCircle(count: number, turn = 0): [number, number][] {
  return Array.from({ length: count }, (_, i) => [Math.sin((2 * Math.PI * (i + turn)) / count), -Math.cos((2 * Math.PI * (i + turn)) / count)]);
}

function circle(frame: Frame, common: Common): Placed {
  if (hasBars(common)) return no('bars need the layout "row" or "column"');
  const all = everything(common);
  const [bare, label] = [Math.max(...all.nodes.map((node) => extent(node, common).width)), largest(common, "beside").width];
  // Labels stand on the outside, on both sides. Long ones may use at most half of the room
  const across = Math.max(label, Math.min(2 * label - bare, common.room.width / 2));
  const points = all.nodes.length === 1 ? [[0, 0] as [number, number]] : onCircle(all.nodes.length);
  return stretched(frame, all, points, common, { width: across, height: 2 * largest(common, "below").height - bare }, true);
}

/** Puts points into the room. With room for labels around them, as far as there is any. */
function stretched(frame: Frame, all: Frame, points: [number, number][], common: Common, outside: { width: number; height: number }, round: boolean): Placed {
  const { room } = common;
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [wide, high] = [room.width - outside.width - 2 * EDGE, room.height - outside.height - 2 * EDGE];
  if (wide <= 0 || high <= 0) return no("the largest part is larger than the picture");
  const [across, down] = [x1 > x0 ? wide / (x1 - x0) : 0, y1 > y0 ? high / (y1 - y0) : 0];
  const small = Math.min(across || down, down || across);
  // A circle stays round. A network may get a little wider than high, or the other way round
  const limit = round ? 1 : 1.5;
  const [sx, sy] = [Math.min(across, small * limit), Math.min(down, small * limit)];
  const where = new Map(all.nodes.map(({ id }, i): [string, [number, number]] => [id, points[i] ?? [0, 0]]));
  const placed = places(frame, common, ({ id }) => {
    const [x, y] = where.get(id) ?? [0, 0];
    return [room.width / 2 + (x - (x0 + x1) / 2) * sx, room.height / 2 + (y - (y0 + y1) / 2) * sy];
  });
  return apart(frame, placed);
}

/** Parts that are joined stand near each other. Tries several starts and takes the clearest result. */
function network(frame: Frame, common: Common): Placed {
  if (hasBars(common)) return no('bars need the layout "row" or "column"');
  const all = everything(common);
  if (all.nodes.length < 3) return circle(frame, common);
  const outside = { width: largest(common, "below").width, height: largest(common, "below").height };
  let best: { placed: Placed; cost: number } | undefined;
  for (let turn = 0; turn < 8; turn++) {
    const placed = stretched(all, all, settled(all, turn), common, outside, false);
    const cost = placed.ok ? tangle(all, placed.boxes) : Infinity;
    if (!best || cost < best.cost) best = { placed, cost };
  }
  // Joined parts can end up on each other. On a circle they never do, if there's room at all
  if (!best?.placed.ok) return circle(frame, common);
  const { boxes } = best.placed;
  return { ok: true, boxes: new Map(frame.nodes.flatMap(({ id }) => [[id, boxes.get(id) ?? around(0, 0, { width: 0, height: 0 })] as const])) };
}

/** Moves every part until its distance to each other one fits the number of lines between them. */
function settled({ nodes, links }: Frame, turn: number): [number, number][] {
  const count = nodes.length;
  const index = new Map(nodes.map(({ id }, i) => [id, i]));
  const far = nodes.map((_, i) => nodes.map((__, k) => (i === k ? 0 : Infinity)));
  const set = (i: number, k: number, value: number) => {
    const line = far[i];
    if (line) line[k] = value;
  };
  const get = (i: number, k: number) => far[i]?.[k] ?? Infinity;
  for (const { from, to } of links) {
    const [i, k] = [index.get(from) ?? 0, index.get(to) ?? 0];
    if (i !== k) set(i, k, 1);
    if (i !== k) set(k, i, 1);
  }
  for (let via = 0; via < count; via++) {
    for (let i = 0; i < count; i++) for (let k = 0; k < count; k++) if (get(i, via) + get(via, k) < get(i, k)) set(i, k, get(i, via) + get(via, k));
  }
  const longest = Math.max(1, ...far.flat().filter((one) => Number.isFinite(one)));
  // Every start is another order on a circle, so the result is another one too
  const order = nodes.map((_, i) => (i * (2 * turn + 1) + turn) % count);
  const ring = onCircle(count, turn / 8);
  const complete = new Set(order).size === count;
  let points = nodes.map((_, i): [number, number] => {
    const [x, y] = ring[complete ? (order[i] ?? i) : i] ?? [0, 0];
    return [(x * longest) / 2, (y * longest) / 2];
  });
  for (let round = 0; round < 120; round++) {
    points = points.map(([x, y], i) => {
      let [sumX, sumY, weights] = [0, 0, 0];
      for (const [k, [otherX, otherY]] of points.entries()) {
        if (k === i) continue;
        const wanted = Number.isFinite(get(i, k)) ? get(i, k) : longest * 0.75 + 0.5;
        const now = Math.hypot(x - otherX, y - otherY) || 0.001;
        const weight = 1 / wanted ** 2;
        sumX += weight * (otherX + ((x - otherX) * wanted) / now);
        sumY += weight * (otherY + ((y - otherY) * wanted) / now);
        weights += weight;
      }
      return [sumX / weights, sumY / weights];
    });
  }
  return points;
}

/** How hard a network is to read: lines through parts count most, then lines through lines. */
function tangle({ nodes, links }: Frame, boxes: Map<string, Box>): number {
  const ends = links.flatMap(({ from, to }) => {
    const [a, b] = [boxes.get(from), boxes.get(to)];
    return a && b && from !== to ? [{ from, to, a: middle(a), b: middle(b) }] : [];
  });
  let cost = 0;
  for (const [i, { from, to, a, b }] of ends.entries()) {
    for (const { id } of nodes) {
      const box = boxes.get(id);
      if (box && id !== from && id !== to && crosses(...a, ...b, box)) cost += 5;
    }
    for (const other of ends.slice(i + 1)) {
      if ([other.from, other.to].some((id) => id === from || id === to)) continue;
      if (turns(a, b, other.a) !== turns(a, b, other.b) && turns(other.a, other.b, a) !== turns(other.a, other.b, b)) cost += 1;
    }
  }
  return cost;
}

const turns = ([ax, ay]: [number, number], [bx, by]: [number, number], [cx, cy]: [number, number]) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax) > 0;
