/**
 * Tries a drawing plan for the agent server, on the phone and on the laptop:  node player/server/try.ts < wanted.json
 * It says everything that doesn't fit, and which kinds of step nobody would see. It draws nothing. The server has
 * checked the plan and the records before.
 */
import { text } from "node:stream/consumers";
import type { DrawingPlan, StepRecord } from "../formats/types.ts";
import { arrange, type Arranged } from "../layout/arrange.ts";
import type { Meaning, Panel } from "../layout/shapes.ts";

export interface Question {
  plan: DrawingPlan;
  approaches: { name: string; record: StepRecord }[];
}

/** In plain sentences, and nothing if all is well. */
export function problems({ plan, approaches }: Question): string[] {
  const tried = (["phone", "laptop"] as const).map((size) => arrange(plan, approaches, size));
  const drawn = tried.find((one) => one.ok);
  return [
    ...tried.flatMap((one) => (one.ok ? [] : one.problems)),
    ...(drawn ? hidden(drawn, approaches).map((kind) => `Nothing in the picture changes in a "${kind}" step, so nobody can see that it happened.`) : []),
  ];
}

/** Goes through all steps, and collects the kinds that never change anything. What is true on one size is true on the other. */
function hidden(drawn: Extract<Arranged, { ok: true }>, approaches: Question["approaches"]): string[] {
  const [all, visible] = [new Map<string, number>(), new Set<string>()];
  let before: Panel[] = [];
  for (let n = 1; n <= drawn.steps; n++) {
    const { panels } = drawn.at(n);
    for (const [i, panel] of panels.entries()) {
      const step = approaches[i]?.record.steps[n - 1];
      if (!step) continue;
      all.set(step.kind, n);
      if (shows(before[i], panel)) visible.add(step.kind);
    }
    before = panels;
  }
  // At the very first step, everything appears. So a kind that comes only there can be seen in any case
  return [...all].flatMap(([kind, last]) => (last === 1 || visible.has(kind) ? [] : [kind]));
}

/** That something from the step before fades doesn't count. Everything else does, and also what is looked at once more. */
function shows(before: Panel | undefined, now: Panel): boolean {
  if ([...now.shapes, ...now.labels].some(({ colour }) => colour === "active")) return true;
  return before !== undefined && faded(before) !== faded(now);
}

function faded({ shapes, labels }: Panel): string {
  return JSON.stringify([shapes.map((one) => Object.assign(calm(one), { everyone: false })), labels.map(calm)]);
}

const calm = <T extends { colour: Meaning }>(one: T): T => Object.assign({}, one, one.colour === "active" && { colour: "seen" });

if (import.meta.main) process.stdout.write(JSON.stringify(problems(JSON.parse(await text(process.stdin)))));
