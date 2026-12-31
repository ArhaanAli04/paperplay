/** The part of a room that anything is ever drawn in, so that a page can show it as large as possible. */
import { DOWN, UP } from "../font/measure.ts";
import type { Arranged } from "./arrange.ts";
import type { Box } from "./shapes.ts";
import { GROUND, GROWN } from "./sizes.ts";

/** Around it: a little more than the frame of a part that is being looked at. */
const AIR = 7;

/** It's the same for every approach and every step, so nothing jumps, and what is alike stays at the same place. */
export function cutOf({ at, steps }: Extract<Arranged, { ok: true }>): Box {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  const holds = (x: number, y: number, wide: number, high: number) => {
    [left, top] = [Math.min(left, x), Math.min(top, y)];
    [right, bottom] = [Math.max(right, x + wide), Math.max(bottom, y + high)];
  };
  const [aside, above] = GROUND;
  for (let n = 1; n <= steps; n++) {
    for (const { shapes, labels } of at(n).panels) {
      for (const shape of shapes) {
        if ("r" in shape) holds(shape.x - shape.r * GROWN, shape.y - shape.r * GROWN, 2 * shape.r * GROWN, 2 * shape.r * GROWN);
        else if (shape.type !== "line") holds(shape.x, shape.y, shape.width, shape.height);
      }
      for (const { x, y, width, size } of labels) holds(x - aside, y - size * UP - above, width + 2 * aside, size * (UP + DOWN) + 2 * above);
    }
  }
  return { x: Math.floor(left - AIR), y: Math.floor(top - AIR), width: Math.ceil(right - left + 2 * AIR), height: Math.ceil(bottom - top + 2 * AIR) };
}
