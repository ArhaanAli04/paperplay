/** The plain list of what to draw and where. Drawing uses it, and so do the checks: what isn't in here isn't in the picture. */
import type { Facts } from "../formats/types.ts";

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What a part stands for at this moment. The same meaning looks the same in every concept. */
export type Meaning = "waiting" | "active" | "seen" | "result" | "rejected";

/** What every part has, besides its form and its place. */
interface Shown {
  id: string;
  colour: Meaning;
  /** Larger or thicker than usual. */
  grown: boolean;
  /** The values of the record that it stands for, so that a check can read them back. */
  values: Facts;
  /** The id of the box that holds it. */
  inside?: string;
  /** Every part of its type is active at once. Then a ring around each one would tell nobody anything. */
  everyone?: boolean;
  /** Between two steps: how much of a line, an arrow or a bar is there already, or how far a box is filled, from 0 to 1. All of it, if it's left out. */
  along?: number;
  /** Between two steps: how much of a part can be seen, from 0 to 1. */
  fade?: number;
}

/** A part, at its place in the room of its approach. */
export type Shape = Shown & Form;

type Form =
  /** x and y are its middle. A pointer is an arrow that shows a direction, in degrees: 0 is right, 90 is down. */
  | { type: "dot"; x: number; y: number; r: number }
  | { type: "pointer"; x: number; y: number; r: number; angle: number }
  /** x and y are the upper left corner. */
  | ({ type: "cell" } & Box)
  /** An open box holds other parts. Its name stands at its top. */
  | ({ type: "box"; open: boolean } & Box)
  /** Grows to the right or up. */
  | ({ type: "bar"; grows: "right" | "up" } & Box)
  /** From the edge of one part to the edge of another. With a head, it's an arrow. */
  | { type: "line"; x1: number; y1: number; x2: number; y2: number; head: boolean };

/** One line of text. x is where it starts, y is the line that its letters stand on. */
export interface Word {
  text: string;
  x: number;
  y: number;
  width: number;
  size: number;
  weight: 400 | 600;
}

export interface Label extends Word {
  /** The id of the part that it belongs to. */
  of: string;
  /** What that part means at this moment. */
  colour: Meaning;
  /** Beside its part, inside it, or alone: then the label is a part itself. */
  stands: "beside" | "inside" | "alone";
  /** The question names its dot. Then it stands on a ground of its own, so that nobody has to search for it. */
  named?: true;
  fade?: number;
}

export interface Panel extends Box {
  approach: string;
  /** The number of its step, which stays the same once it has finished, and the count at that step. */
  n: number;
  count: number;
  /** What somebody hears who can't see it. */
  spoken: string;
  shapes: Shape[];
  labels: Label[];
}

export interface Picture {
  /** How thick a plain line is. */
  stroke: number;
  width: number;
  height: number;
  /** The two plain lines above the picture. */
  lines: Word[];
  /** One for each approach. Its shapes and labels count from its own upper left corner. */
  panels: Panel[];
  names: Word[];
  numbers: Word[];
  sentences: Word[];
  /** On the laptop, what's left of the column at the side. A page may put something there, such as the papers. */
  side?: Box;
}

/** Do two boxes lie on each other? With a gap, they also have to stay apart. */
export function meet(a: Box, b: Box, gap = 0): boolean {
  return a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;
}

export function inside(a: Box, room: { width: number; height: number }, edge = 0): boolean {
  return a.x >= edge && a.y >= edge && a.x + a.width <= room.width - edge && a.y + a.height <= room.height - edge;
}

/** Does a line go through a box? */
export const crosses = (x1: number, y1: number, x2: number, y2: number, box: Box) => lengthIn(x1, y1, x2, y2, box) > 0;

/** How much of a line lies inside a box. */
export function lengthIn(x1: number, y1: number, x2: number, y2: number, box: Box): number {
  let [from, to] = [0, 1];
  for (const [start, way, low, high] of [
    [x1, x2 - x1, box.x, box.x + box.width],
    [y1, y2 - y1, box.y, box.y + box.height],
  ] as const) {
    if (way === 0) {
      if (start < low || start > high) return 0;
      continue;
    }
    const [a, b] = [(low - start) / way, (high - start) / way];
    from = Math.max(from, Math.min(a, b));
    to = Math.min(to, Math.max(a, b));
  }
  return Math.max(0, to - from) * Math.hypot(x2 - x1, y2 - y1);
}

/** Places are kept to a hundredth of a pixel, so that a saved list stays short and never says -0. */
export const tidy = (value: number) => Math.round(value * 100) / 100 || 0;
