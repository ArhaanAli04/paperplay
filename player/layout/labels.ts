/**
 * Finds a place for every label: beside its own part, inside the room, and never on another label or on a part.
 * It keeps off the lines too, wherever it can.
 */
import { DOWN, UP, widthOf } from "../font/measure.ts";
import type { Node } from "./places.ts";
import { type Box, crosses, inside, type Label, meet, type Shape, tidy } from "./shapes.ts";
import type { Size } from "./sizes.ts";

type Side = "right" | "left" | "above" | "below" | "right above" | "left above" | "right below" | "left below";

/** Where a label goes if there's a choice. */
const FIRST: Record<string, Side[]> = {
  row: ["below"],
  grid: ["below"],
  column: ["right"],
  tree: ["below", "right", "left", "above"],
};
const ALL: Side[] = ["right above", "right", "above", "left above", "left", "right below", "below", "left below"];
const AWAY = [2, 5, 9];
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

export function placeLabels(nodes: Node[], boxes: Map<string, Box>, lines: Shape[], layout: string, room: { width: number; height: number }, size: Size): { ok: true; labels: Label[] } | { ok: false; problem: string } {
  const letters = size.letters.label;
  const [solid, fixed, open] = [[...boxes.entries()], [] as Label[], [] as { node: Node; text: string; choices: Choice[] }[]];
  for (const node of nodes) {
    const own = boxes.get(node.id);
    if (node.text === undefined || !own) continue;
    const text = { width: widthOf(node.text, letters, 600), height: letters * (UP + DOWN) };
    if (text.width > room.width - 2) return { ok: false, problem: `the label "${node.text}" needs ${Math.ceil(text.width)} pixels, and there are ${Math.floor(room.width - 2)}` };
    const at = ownPlace(node, own, text, layout);
    if (at) {
      if (!inside(at, room)) return { ok: false, problem: `the label "${node.text}" leaves the picture` };
      fixed.push(labelAt(node.id, node.text, at, letters));
      continue;
    }
    const sides = FIRST[layout] ?? outward(own, room, layout);
    const choices = [...new Set([...sides, ...ALL])].flatMap((side, rank) =>
      AWAY.flatMap((away): Choice[] => {
        const box = beside(own, text, side, away);
        if (!inside(box, room, EDGE) || solid.some(([, one]) => meet(box, one, AIR))) return [];
        const crossed = lines.filter((line) => line.type === "line" && crosses(line.x1, line.y1, line.x2, line.y2, box)).length;
        return [{ box, cost: rank * 0.3 + away * 0.15 + crossed * 3 + (nearestIsOther(box, own, solid) ? 4 : 0) }];
      }),
    );
    if (choices.length === 0) return { ok: false, problem: `there's no room for the label "${node.text}"` };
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
    return box ? [labelAt(node.id, text, box, letters)] : [];
  });
  return { ok: true, labels: [...fixed, ...labels] };
}

/** The text of a box stands in its middle, and the text of a bar where the bar begins. */
function ownPlace(node: Node, own: Box, text: { width: number; height: number }, layout: string): Box | undefined {
  const middle = { x: own.x + (own.width - text.width) / 2, y: own.y + (own.height - text.height) / 2, ...text };
  if (node.type === "box" || node.type === "cell" || node.type === "label") return middle;
  if (node.type !== "bar") return undefined;
  return layout === "row" ? { ...middle, y: own.y + own.height + 4 } : { ...middle, x: 4 };
}

function beside(own: Box, text: { width: number; height: number }, side: Side, away: number): Box {
  const slant = side.includes(" ") ? 0.7 : 1;
  const out = away * slant + (slant === 1 ? 0 : -0.2 * Math.min(own.width, own.height));
  const x = side.startsWith("right") ? own.x + own.width + out : side.startsWith("left") ? own.x - text.width - out : own.x + (own.width - text.width) / 2;
  const y = side.endsWith("below") ? own.y + own.height + out : side.endsWith("above") ? own.y - text.height - out : own.y + (own.height - text.height) / 2;
  return { x, y, ...text };
}

/** On a circle, labels stand on the outside. */
function outward(own: Box, room: { width: number; height: number }, layout: string): Side[] {
  if (layout !== "circle") return [];
  const [x, y] = [own.x + own.width / 2 - room.width / 2, own.y + own.height / 2 - room.height / 2];
  if (Math.abs(x) < 4) return [y < 0 ? "above" : "below"];
  return [x > 0 ? "right" : "left"];
}

function nearestIsOther(box: Box, own: Box, solid: [string, Box][]): boolean {
  const gap = (one: Box) => Math.hypot(Math.max(0, one.x - box.x - box.width, box.x - one.x - one.width), Math.max(0, one.y - box.y - box.height, box.y - one.y - one.height));
  const mine = gap(own);
  return solid.some(([, one]) => one !== own && gap(one) <= mine);
}

function labelAt(of: string, text: string, box: Box, size: number): Label {
  return { of, text, x: tidy(box.x), y: tidy(box.y + size * UP), width: tidy(box.width), size, weight: 600 };
}
