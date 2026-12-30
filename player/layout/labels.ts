/**
 * Finds a place for every label: right beside its own part, inside the room, and never on another label or on a part.
 * A label is always clearly closer to its own part than to any other, so that nobody has to guess whose name it is.
 * If there's a choice, it keeps off the lines.
 */
import { DOWN, UP, widthOf } from "../font/measure.ts";
import type { Node } from "./places.ts";
import { type Box, inside, type Label, lengthIn, meet, type Shape, tidy } from "./shapes.ts";
import { GROWN, type Size } from "./sizes.ts";

/** Directions around a part, in degrees: 0 is right, 90 is below. The ones that read best come first. */
const AROUND = [0, 270, 180, 90, 315, 225, 45, 135, 337.5, 292.5, 202.5, 247.5, 22.5, 67.5, 157.5, 112.5];
const FIRST: Record<string, number[]> = { row: [90], grid: [90], column: [0], tree: [90, 0, 180, 270] };
/** Between a part at its largest and its label. */
const AWAY = [1.5, 3.5];
/** Any other part is at least this much further away than the own one. */
export const CLEARER = 3;
/** Between a label and the edge of the picture. */
const EDGE = 3;
/** Letters of neighbours need a little air between them. */
const AIR = 1;
/** After this many tries, there's no place that is worth looking for. */
const TRIES = 4000;

interface Choice {
  box: Box;
  cost: number;
}

interface Solid {
  id: string;
  box: Box;
  round: boolean;
}

type Text = Pick<Box, "width" | "height">;

export function placeLabels(nodes: Node[], boxes: Map<string, Box>, lines: Shape[], layout: string, room: Text, size: Size): { ok: true; labels: Label[] } | { ok: false; problem: string } {
  const letters = size.letters.label;
  const [fixed, open] = [[] as Label[], [] as { node: Node; text: string; choices: Choice[] }[]];
  const solid = nodes.flatMap(({ id, type }): Solid[] => {
    const box = boxes.get(id);
    return box ? [{ id, box, round: type === "dot" || type === "pointer" }] : [];
  });
  for (const node of nodes) {
    const own = solid.find(({ id }) => id === node.id);
    if (node.text === undefined || !own) continue;
    const text = { width: widthOf(node.text, letters, 600), height: letters * (UP + DOWN) };
    if (text.width > room.width - 2) return { ok: false, problem: `the label "${node.text}" needs ${Math.ceil(text.width)} pixels, and there are ${Math.floor(room.width - 2)}` };
    const at = ownPlace(node, own.box, text, layout);
    if (at) {
      if (!inside(at, room)) return { ok: false, problem: `the label "${node.text}" leaves the picture` };
      fixed.push(labelAt(node, node.text, at, letters));
      continue;
    }
    const first = layout === "circle" ? outward(own.box, room) : (FIRST[layout] ?? []);
    const choices = [...new Set([...first, ...AROUND])].flatMap((angle, rank) =>
      AWAY.flatMap((away): Choice[] => {
        const box = beside(own.box, text, angle, away);
        if (!inside(box, room, EDGE)) return [];
        const mine = apart(box, own);
        const others = Math.min(Infinity, ...solid.flatMap((one) => (one === own ? [] : [apart(box, one)])));
        if (others < mine + CLEARER) return [];
        const crossed = lines.reduce((sum, line) => sum + (line.type === "line" ? lengthIn(line.x1, line.y1, line.x2, line.y2, box) : 0), 0);
        return [{ box, cost: rank * 0.1 + away * 0.1 + crossed * 0.25 + Math.max(0, 6 - (others - mine)) * 0.3 }];
      }),
    );
    if (choices.length === 0) return { ok: false, problem: `there's no room for the label "${node.text}" beside its own part` };
    open.push({ node, text: node.text, choices: choices.toSorted((a, b) => a.cost - b.cost) });
  }

  // The label with the fewest choices goes first. If one finds no place, the one before it moves
  const order = open.toSorted((a, b) => a.choices.length - b.choices.length);
  const taken: Box[] = [];
  let tries = 0;
  const found = (i: number): boolean => {
    const next = order[i];
    if (!next) return true;
    for (const { box } of next.choices) {
      if (++tries > TRIES) return false;
      if (taken.some((one) => meet(one, box, AIR))) continue;
      taken.push(box);
      if (found(i + 1)) return true;
      taken.pop();
    }
    return false;
  };
  if (!found(0)) return { ok: false, problem: `there's no room for all ${open.length} labels beside their parts` };
  const labels = order.flatMap(({ node, text }, i) => {
    const box = taken[i];
    return box ? [labelAt(node, text, box, letters)] : [];
  });
  return { ok: true, labels: [...fixed, ...labels] };
}

/** The text of a box stands in its middle, and the text of a bar where the bar begins. */
function ownPlace(node: Node, own: Box, text: Text, layout: string): Box | undefined {
  const middle = { x: own.x + (own.width - text.width) / 2, y: own.y + (own.height - text.height) / 2, ...text };
  if (node.type === "box" || node.type === "cell" || node.type === "label") return middle;
  if (node.type !== "bar") return undefined;
  return layout === "row" ? { ...middle, y: own.y + own.height + 4 } : { ...middle, x: 4 };
}

const slide = (value: number) => Math.max(-1, Math.min(1, value * Math.SQRT2));

/** Beside a round part, in any direction. The side of the text that faces the part slides along with the angle. */
function beside(own: Box, text: Text, angle: number, away: number): Box {
  const [far, turn] = [(own.width / 2) * GROWN + away, (angle * Math.PI) / 180];
  const x = own.x + own.width / 2 + Math.cos(turn) * far + (slide(Math.cos(turn)) * text.width) / 2;
  const y = own.y + own.height / 2 + Math.sin(turn) * far + (slide(Math.sin(turn)) * text.height) / 2;
  return { x: x - text.width / 2, y: y - text.height / 2, ...text };
}

/** On a circle, labels stand on the outside. */
function outward(own: Box, room: Text): number[] {
  const angle = (Math.atan2(own.y + own.height / 2 - room.height / 2, own.x + own.width / 2 - room.width / 2) * 180) / Math.PI;
  return [Math.round(angle / 22.5) * 22.5];
}

/** From a label to the edge of a part. A round part counts at its largest. */
export function apart(box: Box, { box: part, round }: Pick<Solid, "box" | "round">): number {
  const [x, y] = [part.x + part.width / 2, part.y + part.height / 2];
  const [w, h] = round ? [0, 0] : [part.width / 2, part.height / 2];
  const gap = Math.hypot(Math.max(0, x - w - box.x - box.width, box.x - x - w), Math.max(0, y - h - box.y - box.height, box.y - y - h));
  return gap - (round ? (part.width / 2) * GROWN : 0);
}

function labelAt({ id, type }: Node, text: string, box: Box, size: number): Label {
  return { of: id, colour: "waiting", alone: type === "label", text, x: tidy(box.x), y: tidy(box.y + size * UP), width: tidy(box.width), size, weight: 600 };
}
