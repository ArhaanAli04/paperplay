/** What each part means at each step: what the drawing plan says about every kind of step, one step after the other. */
import { fill } from "../formats/check.ts";
import type { DrawingPlan, StepRecord } from "../formats/types.ts";
import type { Frame } from "./places.ts";
import type { Meaning } from "./shapes.ts";

export interface Look {
  colour: Meaning;
  grown: boolean;
}

/** What a part looks like now, and what it goes back to when its active step is over. */
interface Now extends Look {
  after: Look;
}

const SEEN: Look = { colour: "seen", grown: false };

/** One list of looks for each step, by the id of the part. What isn't in it is still waiting. */
export function looksOf(plan: DrawingPlan, record: StepRecord, frames: Frame[]): Map<string, Look>[] {
  let now = new Map<string, Now>();
  return record.steps.map((step, i) => {
    const frame = frames[i] ?? { nodes: [], links: [] };
    const there = new Set([...frame.nodes, ...frame.links].map(({ id }) => id));
    // "active" lasts for one step. A part that has left the picture starts again if it comes back
    now = new Map([...now].flatMap(([id, look]) => (there.has(id) ? [[id, { ...look.after, after: look.after }] as const] : [])));
    for (const { part, path, colour, grow } of plan.looks[step.kind] ?? []) {
      const fact = (name: string) => (Object.hasOwn(step.facts, name) ? step.facts[name] : undefined);
      const list = path === undefined ? undefined : fact(path.slice(1, -1));
      const ids = Array.isArray(list) ? along(frame, list) : named(frame, fill(part ?? "", fact) ?? "");
      for (const id of ids) {
        const look = { colour, grown: grow === true };
        // What was rejected or found stays so, also when a later step looks at it once more
        const before = now.get(id)?.after;
        const keeps = before && (before.colour === "rejected" || before.colour === "result");
        now.set(id, { ...look, after: colour !== "active" ? look : keeps ? before : SEEN });
      }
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
