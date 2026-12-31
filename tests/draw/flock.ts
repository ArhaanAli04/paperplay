/** A flock as large as anybody will ever draw one, to see whether everything still moves smoothly. */
import type { DrawingPlan, Facts, StepRecord } from "../../player/formats/types.ts";
import type { Made } from "./made.ts";

const SIZE = 60;

/** The same flock every time. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48_271) % 2_147_483_647;
    return state / 2_147_483_647;
  };
}

const round = (value: number) => Math.round(value * 100) / 100;
/** Whoever leaves on one side comes back on the other. */
const place = (value: number) => (value + SIZE) % SIZE;

function flying(approach: string, count: number, moves: number, near: number): StepRecord {
  const chance = random(7);
  let birds = Array.from({ length: count }, (_, id) => ({ id, x: chance() * SIZE, y: chance() * SIZE, angle: (chance() * 2 - 1) * Math.PI }));
  const written = () => birds.map(({ id, x, y }) => ({ id, x: round(x), y: round(y) }));
  const example: Facts = { size: SIZE, birds: written() };
  const steps = Array.from({ length: moves }, (_, i): StepRecord["steps"][number] => {
    const old = birds;
    birds = old.map((bird) => {
      const seen = old.filter(({ x, y }) => (x - bird.x) ** 2 + (y - bird.y) ** 2 <= near ** 2);
      const angle = Math.atan2(seen.reduce((sum, one) => sum + Math.sin(one.angle), 0), seen.reduce((sum, one) => sum + Math.cos(one.angle), 0)) + (chance() - 0.5) * 0.2;
      return { id: bird.id, x: place(bird.x + Math.cos(angle)), y: place(bird.y + Math.sin(angle)), angle };
    });
    const together = Math.hypot(birds.reduce((sum, { angle }) => sum + Math.cos(angle), 0), birds.reduce((sum, { angle }) => sum + Math.sin(angle), 0)) / count;
    return { n: i + 1, kind: "move", facts: { birds: written() }, count: Math.round(together * 100) };
  });
  return { version: 1, approach, example, settings: { near }, units: { count: "percent" }, steps, result: {} };
}

export function flock(plan: DrawingPlan, count: number, moves = 30): Made {
  return {
    title: `${count} birds`,
    plan: { ...plan, looks: { move: plan.looks.move ?? [] }, say: { move: plan.say.move ?? "" } },
    shown: [
      { name: "Looks far", record: flying("far", count, moves, 5) },
      { name: "Looks near", record: flying("near", count, moves, 1) },
    ],
  };
}
