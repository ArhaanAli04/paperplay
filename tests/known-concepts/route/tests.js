// Tests for the shortest route, written by hand from the two papers. They run only in the sandbox, like the methods.
const differ = (expected, got) => ({ expected, got });
const near = (a, b) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const straight = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** A map on which every place can be reached. A road is never shorter than the straight line. */
function make(sizes, random) {
  const whole = (below) => Math.floor(random() * below);
  const places = [];
  while (places.length < sizes.places) {
    const place = { name: LETTERS[places.length], x: whole(100), y: whole(100) };
    if (places.every((other) => straight(place, other) > 5)) places.push(place);
  }
  const roads = [];
  const build = (a, b) => {
    if (a === b || roads.some((road) => road.includes(a.name) && road.includes(b.name))) return;
    const bends = random() < 0.6 ? 1 : 1 + random() * 0.6;
    roads.push([a.name, b.name, Math.ceil(straight(a, b) * bends * 10) / 10]);
  };
  for (let i = 1; i < places.length; i++) build(places[i], places[whole(i)]);
  for (let i = 0; i < 100 && roads.length < sizes.roads; i++) build(places[whole(places.length)], places[whole(places.length)]);
  const from = whole(places.length);
  const to = (from + 1 + whole(places.length - 1)) % places.length;
  return { example: { places, roads, from: places[from].name, to: places[to].name }, settings: {} };
}

const roadBetween = ({ roads }, a, b) => roads.find((road) => a !== b && road[0] !== road[1] && road.slice(0, 2).includes(a) && road.slice(0, 2).includes(b));

/** The shortest way from the start to every place: try every road again until nothing gets shorter. */
function distances({ places, roads, from }) {
  const best = Object.fromEntries(places.map(({ name }) => [name, name === from ? 0 : Infinity]));
  for (let changed = true; changed; ) {
    changed = false;
    for (const [a, b, length] of roads) {
      for (const [one, two] of [[a, b], [b, a]]) {
        if (best[one] + length < best[two] - 1e-9) {
          best[two] = best[one] + length;
          changed = true;
        }
      }
    }
  }
  return best;
}

const checks = (record) => record.steps.filter(({ kind }) => kind === "check").map((step) => ({ ...step.facts, count: step.count }));

function endsWithTheResult({ steps, result }) {
  const last = steps.at(-1);
  if (last.kind !== "finish") return differ('"finish" as the last step', last.kind);
  if (steps.slice(0, -1).some(({ kind }) => kind !== "check")) return differ('only "check" before the last step', steps.map(({ kind }) => kind));
  if (!same(last.facts.route, result.route) || last.facts.length !== result.length) return differ(result, last.facts);
}

function joinsStartAndEnd({ example, result: { route } }) {
  if (route[0] !== example.from || route.at(-1) !== example.to) return differ(`a route from ${example.from} to ${example.to}`, route);
  for (let i = 1; i < route.length; i++) {
    if (!roadBetween(example, route[i - 1], route[i])) return differ(`only roads that are on the map`, `${route.join(" ")}, but there's no road from ${route[i - 1]} to ${route[i]}`);
  }
}

function lengthIsTheRoads({ example, result: { route, length } }) {
  let sum = 0;
  for (let i = 1; i < route.length; i++) sum += roadBetween(example, route[i - 1], route[i])[2];
  if (!near(sum, length)) return differ(sum, length);
}

function isTheShortest({ example, result: { length } }) {
  const shortest = distances(example)[example.to];
  if (!near(shortest, length)) return differ(shortest, length);
}

function checksEachPlaceOnce(record) {
  const names = checks(record).map(({ place }) => place);
  const twice = names.find((name, i) => names.indexOf(name) !== i);
  if (twice !== undefined) return differ(`${twice} once`, names);
  const wrong = checks(record).find(({ count }, i) => count !== i + 1);
  if (wrong || record.steps.at(-1).count !== names.length) return differ(`a count that goes up by 1 with each place, to ${names.length}`, record.steps.map(({ count }) => count));
}

function knowsTheWayThere(record) {
  const real = distances(record.example);
  const wrong = checks(record).find(({ place, distance }) => !near(real[place], distance));
  if (wrong) return differ(`${wrong.place} at the distance ${real[wrong.place]}`, wrong.distance);
}

function inOrder(record, rank) {
  const { places, to } = record.example;
  const names = checks(record).map(({ place }) => place);
  if (names.at(-1) !== to) return differ(`${to}, the end, as the last place checked`, names.at(-1));
  for (let i = 1; i < names.length; i++) {
    if (rank(names[i]) < rank(names[i - 1]) - 1e-6) return differ(`${names[i]} (${rank(names[i])}) before ${names[i - 1]} (${rank(names[i - 1])})`, names);
  }
  const needless = names.find((name) => rank(name) > rank(to) + 1e-6);
  if (needless) return differ(`no check of ${needless}, because the end comes first`, names);
  const missing = places.find(({ name }) => rank(name) < rank(to) - 1e-6 && !names.includes(name));
  if (missing) return differ(`a check of ${missing.name}, because it comes before the end`, names);
}

function nearestFirst(record) {
  const real = distances(record.example);
  return inOrder(record, (name) => real[name]);
}

function mostPromisingFirst(record) {
  const { places, to } = record.example;
  const real = distances(record.example);
  const end = places.find(({ name }) => name === to);
  return inOrder(record, (name) => real[name] + straight(places.find((place) => place.name === name), end));
}

/** Walks every route that visits no place twice. */
function everyRoute({ roads, from, to }) {
  let shortest = Infinity;
  const walk = (at, seen, length) => {
    if (at === to) shortest = Math.min(shortest, length);
    else for (const [a, b, more] of roads) {
      const next = a === at ? b : b === at ? a : undefined;
      if (next !== undefined && !seen.includes(next)) walk(next, [...seen, next], length + more);
    }
  };
  walk(from, [from], 0);
  return { length: shortest };
}
