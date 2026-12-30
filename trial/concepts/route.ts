import { randomFrom } from "../random.ts";
import type { Concept, Example, StepRecord } from "../types.ts";
import { checkFrame, isFacts, isNumber, near, show } from "./common.ts";

type Town = {
  places: { name: string; x: number; y: number }[];
  roads: [string, string, number][];
  from: string;
  to: string;
};

function town(seed: number, places: number, extraRoads: number): Example {
  const random = randomFrom(seed);
  const points: Town["places"] = [];
  while (points.length < places) {
    const point = { x: Math.floor(random() * 100), y: Math.floor(random() * 100) };
    // Not on top of each other, so that a drawing stays readable
    if (points.every((other) => Math.hypot(other.x - point.x, other.y - point.y) > 60 / Math.sqrt(places))) {
      points.push({ name: String.fromCharCode(65 + points.length), ...point });
    }
  }
  const roads = new Map<string, Town["roads"][number]>();
  const build = (a: number, b: number) => {
    const [one, two] = [points[Math.min(a, b)], points[Math.max(a, b)]];
    if (!one || !two || a === b) return;
    // A road is never shorter than the straight line, and some have bends
    const straight = Math.hypot(one.x - two.x, one.y - two.y);
    const length = Math.ceil(straight * (random() < 0.6 ? 1 : 1 + random() * 0.6) * 10) / 10;
    if (!roads.has(one.name + two.name)) roads.set(one.name + two.name, [one.name, two.name, length]);
  };
  const closest = (from: number, among: number[]) =>
    among.toSorted((a, b) => gap(points[from], points[a]) - gap(points[from], points[b]));
  for (let i = 1; i < places; i++) build(i, closest(i, [...Array(i).keys()])[0] ?? 0);
  for (let i = 0; i < extraRoads; i++) {
    const from = Math.floor(random() * places);
    const others = closest(from, [...Array(places).keys()].filter((other) => other !== from));
    build(from, others[Math.floor(random() * Math.min(4, others.length))] ?? 0);
  }
  const from = Math.floor(random() * places);
  const to = (from + 1 + Math.floor(random() * (places - 1))) % places;
  const name = (i: number) => points[i]?.name ?? "A";
  return { input: { places: points, roads: [...roads.values()], from: name(from), to: name(to) }, settings: {}, seed };
}

function gap(a?: { x: number; y: number }, b?: { x: number; y: number }): number {
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : Infinity;
}

/** The known answer, found in a slow way that neither method uses: try every road again until nothing gets shorter. */
export function distances({ places, roads, from }: Town): Map<string, number> {
  const best = new Map(places.map((place) => [place.name, place.name === from ? 0 : Infinity]));
  for (let changed = true; changed; ) {
    changed = false;
    for (const [a, b, length] of roads) {
      for (const [one, two] of [[a, b] as const, [b, a] as const]) {
        const way = (best.get(one) ?? Infinity) + length;
        if (way < (best.get(two) ?? Infinity) - 1e-9) {
          best.set(two, way);
          changed = true;
        }
      }
    }
  }
  return best;
}

function check(approach: string, record: StepRecord): string[] {
  const problems = checkFrame(record, "check");
  if (problems.length > 0 || !isFacts(record.result)) return problems;
  const map = record.example as unknown as Town;
  const real = distances(map);
  const shortest = real.get(map.to) ?? Infinity;
  const end = map.places.find((place) => place.name === map.to);

  const { route, length } = record.result;
  if (!Array.isArray(route) || route[0] !== map.from || route.at(-1) !== map.to) {
    problems.push(`The route has to start at ${map.from} and end at ${map.to}, but it is ${show(route)}.`);
  } else {
    let sum = 0;
    for (let i = 1; i < route.length; i++) {
      const road = map.roads.find(([a, b]) => (a === route[i - 1] && b === route[i]) || (b === route[i - 1] && a === route[i]));
      if (!road) problems.push(`There is no road between ${show(route[i - 1])} and ${show(route[i])}, but the route uses it.`);
      sum += road?.[2] ?? 0;
    }
    if (problems.length === 0 && !near(sum, shortest)) {
      problems.push(`The route ${show(route)} is ${show(sum)} long, but the shortest one is ${show(shortest)}.`);
    }
  }
  if (!isNumber(length) || !near(length, shortest)) {
    problems.push(`The result says the length is ${show(length)}, but the shortest is ${show(shortest)}.`);
  }

  const checked = new Set<string>();
  /** What the approach sorts by: the distance so far, or that plus the straight line to the end. */
  const rank = (name: string) => {
    const place = map.places.find((one) => one.name === name);
    return (real.get(name) ?? Infinity) + (approach === "a-star" ? gap(place, end) : 0);
  };
  let before = 0;
  for (const step of record.steps.slice(0, -1)) {
    const { place, distance } = step.facts;
    if (typeof place !== "string" || !real.has(place)) {
      problems.push(`Step ${step.n} checks ${show(place)}, which isn't a place on the map.`);
      break;
    }
    if (checked.has(place)) problems.push(`Step ${step.n} checks ${place} a second time.`);
    checked.add(place);
    if (step.count !== checked.size) problems.push(`Step ${step.n} has the count ${step.count}, but ${checked.size} places were checked.`);
    const right = real.get(place) ?? Infinity;
    if (!isNumber(distance) || !near(distance, right)) {
      problems.push(`Step ${step.n} says ${place} is ${show(distance)} away from the start, but the shortest way there is ${show(right)}.`);
    }
    if (rank(place) < before - 1e-6) problems.push(`Step ${step.n} checks ${place} too late. It was more promising than the place before it.`);
    before = Math.max(before, rank(place));
  }
  if (record.steps.at(-2)?.facts.place !== map.to) problems.push(`The last place checked has to be the end, ${map.to}.`);
  if (record.steps.at(-1)?.count !== checked.size) problems.push("The count of the last step has to be the number of places checked.");
  for (const { name } of map.places) {
    if (rank(name) < shortest - 1e-6 && !checked.has(name)) {
      problems.push(`${name} was never checked, although this method can't rule it out before it reaches the end.`);
    }
    if (rank(name) > shortest + 1e-6 && checked.has(name)) {
      problems.push(`${name} was checked, although this method reaches the end before it gets to ${name}.`);
    }
  }
  return problems;
}

export const route: Concept = {
  id: "route",
  title: "Shortest route",
  problem: "Find the shortest route between two places on a map of roads.",
  oneStep: "One step is one place checked: the method takes that place as settled, and won't look at it again.",
  contract: `The example is { places: [{ name, x, y }], roads: [[name, name, length]], from, to }.
- A road can be used in both directions. A road's length is never shorter than the straight line between its two places. x, y and the lengths use the same unit. There is always a route.
- There are no settings.

Record these steps:
- "check", each time a place is settled, with the facts { place, distance }. "distance" is the length of the shortest way from the start to that place. The start is the first place settled. The end is the last one: stop as soon as the end itself is settled, not when it is first seen.
- "finish", once, as the last step, with the facts { route, length }. "route" is the list of names from the start to the end.

"count" is the number of places settled so far. The last step repeats it.
Return the same object as the facts of "finish".`,
  kinds: ["check", "finish"],
  countMeans: "places checked",
  approaches: [
    { id: "dijkstra", name: "Dijkstra", paper: "dijkstra-1959", facts: "" },
    { id: "a-star", name: "A*", paper: "hart-1968", facts: "For the estimate of what is left, use the straight line to the end." },
  ],
  show: town(20, 14, 12),
  examples: (howMany) => Array.from({ length: howMany }, (_, i) => town(1000 + i, 2 + (i % 13), i % 17)),
  check,
};
