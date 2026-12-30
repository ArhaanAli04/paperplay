/**
 * A visual as a film: any moment of it, from the first step to the last. 3 is step 3, and 3.5 is on the way from 3 to 4.
 * The same moment is always the same picture, whether somebody jumped there or watched everything before it.
 */
import type { Arranged } from "../layout/arrange.ts";
import type { Picture } from "../layout/shapes.ts";
import { type Between, between } from "./between.ts";

export interface Film {
  steps: number;
  /** How long one step takes at the usual speed, in milliseconds. */
  step: number;
  /** The share of that time in which things move. In the rest they stand still, so that there's time to read. */
  moves: number;
  at: (moment: number) => Picture;
}

/** A whole film takes about a minute at most, as long as its steps don't get too fast to follow. */
const WHOLE = 60_000;
const [SLOWEST, FASTEST] = [1200, 450];
const MOVE = 550;
/** One step when everything moves all the time. */
const FLOWS = 300;

/** With "still", steps change without sliding. That's for people who have asked their device for less motion. */
export function filmOf(arranged: Extract<Arranged, { ok: true }>, still = false): Film {
  const { steps } = arranged;
  const known: Picture[] = [];
  const stepAt = (n: number) => (known[n] ??= arranged.at(n));
  const flowing = flows(stepAt, steps);
  const step = flowing ? FLOWS : Math.max(FASTEST, Math.min(SLOWEST, WHOLE / steps));
  const moves = flowing ? 1 : Math.min(MOVE, step * 0.6) / step;
  let last: { from: number; at: Between } | undefined;
  return {
    steps,
    step,
    moves,
    at: (moment) => {
      const now = Math.max(1, Math.min(steps, moment));
      const from = Math.floor(now);
      if (from === now) return stepAt(from);
      if (still) return stepAt(from + 1);
      if (last?.from !== from) last = { from, at: between(stepAt(from), stepAt(from + 1)) };
      const t = Math.min(1, (now - from) / moves);
      return last.at(flowing ? t : smooth(t));
    },
  };
}

/** Starts and ends gently. */
const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * Do most parts move at most steps, as in a flock of birds? Then a stop after every step would look like a stutter,
 * so such a film runs without stops.
 */
function flows(at: (n: number) => Picture, steps: number): boolean {
  if (steps < 3) return false;
  let many = 0;
  let old = at(1);
  for (let n = 2; n <= steps; n++) {
    const next = at(n);
    const was = new Map(old.panels.flatMap((panel) => panel.shapes.map((shape) => [`${panel.approach} ${shape.id}`, shape] as const)));
    const all = next.panels.flatMap((panel) => panel.shapes.flatMap((shape) => (shape.type === "line" ? [] : [{ shape, before: was.get(`${panel.approach} ${shape.id}`) }])));
    const moved = all.filter(({ shape, before }) => before && before.type !== "line" && (before.x !== shape.x || before.y !== shape.y));
    if (moved.length * 2 > all.length) many++;
    old = next;
  }
  return many * 2 > steps - 1;
}
