/** What each part means at each step: what the drawing plan says about every kind of step, one step after the other. */
import { fill } from "../formats/check.ts";
import type { DrawingPlan, StepRecord } from "../formats/types.ts";
import type { Frame } from "./places.ts";
import type { Meaning } from "./shapes.ts";

export interface Look {
  colour: Meaning;
  grown: boolean;
}

/** One list of looks for each step, by the id of the part. What isn't in it is still waiting. */
export function looksOf(plan: DrawingPlan, record: StepRecord, frames: Frame[]): Map<string, Look>[] {
  let now = new Map<string, Look>();
  return record.steps.map((step, i) => {
    // "active" lasts for one step
    now = new Map([...now].map(([id, look]) => [id, look.colour === "active" ? { colour: "seen", grown: false } : look]));
    const frame = frames[i] ?? { nodes: [], links: [] };
    for (const { part, path, colour, grow } of plan.looks[step.kind] ?? []) {
      const fact = (name: string) => (Object.hasOwn(step.facts, name) ? step.facts[name] : undefined);
      const list = path === undefined ? undefined : fact(path.slice(1, -1));
      const ids = Array.isArray(list) ? along(frame, list) : named(frame, fill(part ?? "", fact) ?? "");
      for (const id of ids) now.set(id, { colour, grown: grow === true });
    }
    return now;
  });
}

/** One part, or with a star at the end all that start this way. */
function named({ nodes, links }: Frame, wanted: string): string[] {
  const all = [...nodes, ...links].map(({ id }) => id);
  return all.filter((id) => (wanted.endsWith("*") ? id.startsWith(wanted.slice(0, -1)) : id === wanted));
}

/** The parts that a list names, in order, and whatever joins one of them to the next. */
function along({ nodes, links }: Frame, list: unknown[]): string[] {
  const stops = list.map((value) => nodes.find(({ key }) => key !== undefined && key === String(value))?.id);
  const joined = links.filter(({ from, to, head }) => stops.some((stop, i) => i > 0 && ((stops[i - 1] === from && stop === to) || (!head && stops[i - 1] === to && stop === from))));
  return [...stops.flatMap((id) => (id === undefined ? [] : [id])), ...joined.map(({ id }) => id)];
}
