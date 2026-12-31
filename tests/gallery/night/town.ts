/**
 * The shortest route in a small town, for any start and goal, and with five methods. Dijkstra and A* are the saved code
 * that passed its tests. The other three are written by hand for this design.
 */
import type { Facts, StepRecord } from "../../../player/formats/types.ts";
import { method as aStar } from "../../known-concepts/route/a-star.js?method";
import { method as dijkstra } from "../../known-concepts/route/dijkstra.js?method";
import { known } from "../concepts.ts";
import type { Visual } from "./scene.ts";

export interface Place {
  name: string;
  x: number;
  y: number;
}
interface Town {
  places: Place[];
  roads: [string, string, number][];
  from: string;
  to: string;
}
type Step = (kind: string, facts: Facts, count: number) => void;

const { plan, papers, shown } = known("route");
const town: Town = JSON.parse(JSON.stringify(shown[0]?.record.example));
export const PLACES = town.places;
const FAR = Infinity;

const near = (name: string) => town.roads.flatMap(([a, b, long]) => (a === name ? [{ to: b, long }] : b === name ? [{ to: a, long }] : []));
const apart = (a: string, b: string) => {
  const [one, two] = [a, b].map((name) => town.places.find((place) => place.name === name));
  return one && two ? Math.hypot(one.x - two.x, one.y - two.y) : FAR;
};
const back = (before: Map<string, string>, end: string) => {
  const way = [end];
  for (let now = before.get(end); now !== undefined; now = before.get(now)) way.unshift(now);
  return way;
};
const long = (way: string[]) => way.slice(1).reduce((sum, name, i) => sum + (near(way[i] ?? "").find(({ to }) => to === name)?.long ?? 0), 0);

/** Goes on from the place that looks closest to the goal. Fast, but its route can be too long. */
function ahead(from: string, goal: string, step: Step) {
  const [before, open, seen] = [new Map<string, string>(), [from], new Set([from])];
  for (let count = 1; open.length > 0; count++) {
    open.sort((a, b) => apart(a, goal) - apart(b, goal));
    const place = open.shift() ?? from;
    step("check", { place, distance: long(back(before, place)) }, count);
    if (place === goal) {
      step("finish", { route: back(before, goal), length: long(back(before, goal)) }, count);
      return;
    }
    for (const { to } of near(place)) {
      if (seen.has(to)) continue;
      seen.add(to);
      before.set(to, place);
      open.push(to);
    }
  }
}

/** Dijkstra from the start and from the goal, in turns, until nothing shorter can come. */
function both(from: string, goal: string, step: Step) {
  const sides = [from, goal].map((start) => ({ far: new Map([[start, 0]]), before: new Map<string, string>(), done: new Set<string>() }));
  let [best, middle, count] = [FAR, from, 0];
  const next = (side: (typeof sides)[number]) => [...side.far].filter(([name]) => !side.done.has(name)).toSorted((a, b) => a[1] - b[1])[0];
  for (;;) {
    const heads = sides.map(next);
    const least = heads.map((head) => head?.[1] ?? FAR);
    if ((least[0] ?? FAR) + (least[1] ?? FAR) >= best) break;
    const which = (least[0] ?? FAR) <= (least[1] ?? FAR) ? 0 : 1;
    const [side, other, head] = [sides[which], sides[1 - which], heads[which]];
    if (!side || !other || !head) break;
    const [place, distance] = head;
    side.done.add(place);
    step("check", { place, distance }, ++count);
    for (const { to, long: road } of near(place)) {
      const now = distance + road;
      if (now < (side.far.get(to) ?? FAR)) {
        side.far.set(to, now);
        side.before.set(to, place);
      }
      const whole = (side.far.get(to) ?? FAR) + (other.far.get(to) ?? FAR);
      if (whole < best) [best, middle] = [whole, to];
    }
  }
  const [first, last] = sides;
  if (first && last) step("finish", { route: [...back(first.before, middle), ...back(last.before, middle).toReversed().slice(1)], length: best }, count);
}

/** Bellman and Ford's method with a queue: a place is checked again whenever a shorter way to it turns up. */
function rounds(from: string, goal: string, step: Step) {
  const [far, before, queue] = [new Map([[from, 0]]), new Map<string, string>(), [from]];
  let count = 0;
  while (queue.length > 0) {
    const place = queue.shift() ?? from;
    const distance = far.get(place) ?? 0;
    step("check", { place, distance }, ++count);
    for (const { to, long: road } of near(place)) {
      if (distance + road >= (far.get(to) ?? FAR)) continue;
      far.set(to, distance + road);
      before.set(to, place);
      if (!queue.includes(to)) queue.push(to);
    }
  }
  step("finish", { route: back(before, goal), length: far.get(goal) ?? 0 }, count);
}

export interface Way {
  id: string;
  name: string;
  line: string;
  paper: { authors: string; year: number; title: string };
  run: (from: string, goal: string, step: Step) => void;
}
const saved = (code: typeof aStar) => (from: string, goal: string, step: Step) => void code({ ...shown[0]?.record.example, from, to: goal }, {}, step, Math.random);
const paper = (i: number) => papers[i] ?? { authors: "", year: 0, title: "" };

export const WAYS: Way[] = [
  { id: "dijkstra", name: "Dijkstra", line: "Always goes on from the nearest place.", paper: paper(0), run: saved(dijkstra) },
  { id: "a-star", name: "A*", line: "Heads for the goal first.", paper: paper(1), run: saved(aStar) },
  { id: "both", name: "From both ends", line: "Starts at both ends and meets in the middle.", paper: { authors: "I. Pohl", year: 1971, title: "Bi-directional Search" }, run: both },
  { id: "ahead", name: "Straight ahead", line: "Goes wherever the goal looks closest.", paper: { authors: "J. E. Doran and D. Michie", year: 1966, title: "Experiments with the Graph Traverser Program" }, run: ahead },
  { id: "rounds", name: "Bellman-Ford", line: "Goes over the roads again and again.", paper: { authors: "R. Bellman", year: 1958, title: "On a Routing Problem" }, run: rounds },
];

const records = new Map<string, StepRecord>();
function record(way: Way, from: string, to: string): StepRecord {
  const key = `${way.id} ${from} ${to}`;
  const old = records.get(key);
  if (old) return old;
  const steps: StepRecord["steps"] = [];
  way.run(from, to, (kind, facts, count) => steps.push({ n: steps.length + 1, kind, facts: structuredClone(facts), count }));
  const made: StepRecord = { version: 1, approach: way.id, example: { ...shown[0]?.record.example, from, to }, settings: {}, steps, result: steps.at(-1)?.facts ?? {} };
  records.set(key, made);
  return made;
}

export function route(ids: string[], from = town.from, to = town.to): Visual {
  const ways = WAYS.filter(({ id }) => ids.includes(id));
  return { title: "Shortest route", question: `The shortest way from ${from} to ${to}.`, plan, papers: ways.map((way) => way.paper), shown: ways.map((way) => ({ name: way.name, record: record(way, from, to) })) };
}
export const ENDS = { from: town.from, to: town.to };
