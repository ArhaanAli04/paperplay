/**
 * Writes the broken files:  node tests/formats/make.ts
 * Each one is a good file with one thing changed. What both checkers have to say about it is written here by hand.
 */
import { readFileSync, writeFileSync } from "node:fs";

type File = "record" | "plan" | "visual" | "sheet";
type Json = null | boolean | number | string | Json[] | { [name: string]: Json };
/** Where in the file, and what goes there. Undefined takes it out. */
type Change = [path: string, value: Json | undefined];

const here = (name: string) => new URL(name, import.meta.url);
const good = (file: File) => readFileSync(here(`good/four-places.${file}.json`), "utf8");

const step = (n: number, more = {}): Json => ({ n, kind: "check", facts: { place: "A", distance: 0 }, count: n, ...more });
const GONE = undefined;

const BROKEN: { name: string; file: File; change: Change[] | string; says: string[] }[] = [
  // The file itself
  { name: "not-json", file: "record", change: "{ version: 1 }", says: ["The file isn't valid JSON."] },
  { name: "a-list", file: "record", change: "[]", says: ["The file has to be an object with named values."] },
  { name: "too-large-a-number", file: "record", change: '{ "version": 1e999 }', says: ["The file has a number that is too large."] },
  { name: "too-deep", file: "plan", change: `${"[".repeat(60)}${"]".repeat(60)}`, says: ["The file has lists inside lists more than 50 levels deep."] },

  // The step record
  { name: "no-version", file: "record", change: [["version", GONE]], says: ['The file needs "version".'] },
  { name: "another-version", file: "record", change: [["version", 2]], says: ["version has to be 1."] },
  { name: "no-result", file: "record", change: [["result", GONE]], says: ['The file needs "result".'] },
  { name: "no-steps", file: "record", change: [["steps", []]], says: ["steps has 0 entries, and it needs at least 1."] },
  { name: "step-without-number", file: "record", change: [["steps.1.n", GONE]], says: ['steps[1] needs "n".'] },
  { name: "step-left-out", file: "record", change: [["steps.2.n", 4], ["steps.3.n", 5], ["steps.4.n", 6]], says: ["steps[2].n has to be 3, because the steps count up by one."] },
  { name: "301-steps", file: "record", change: [["steps", Array.from({ length: 301 }, (_, i) => step(i + 1))]], says: ["steps has 301 entries, and at most 300 are allowed."] },
  { name: "seven-kinds", file: "record", change: [["steps", Array.from("abcdefg", (kind, i) => step(i + 1, { kind }))]], says: ["steps has 7 kinds of step, and at most 6 are allowed."] },
  { name: "count-is-text", file: "record", change: [["steps.0.count", "1"]], says: ["steps[0].count has to be a number."] },
  { name: "count-is-true", file: "record", change: [["steps.0.count", true]], says: ["steps[0].count has to be a number."] },
  { name: "looks-in-a-step", file: "record", change: [["steps.0.colour", "blue"]], says: ['steps[0] has "colour", which isn\'t allowed there.'] },
  { name: "a-fact-is-missing", file: "record", change: [["steps.2.facts.distance", GONE]], says: ['steps[2].facts has to have the same names as the first "check" step: distance, place.'] },
  { name: "percentage-above-100", file: "record", change: [["units", { length: "percent" }], ["steps.4.facts.length", 104]], says: ['units says that "length" is a percentage, so it has to be a number from 0 to 100 in every step.'] },
  { name: "unit-of-nothing", file: "record", change: [["units", { speed: "percent" }]], says: ['units has "speed", but no step has such a fact.'] },
  { name: "name-with-spaces", file: "record", change: [["approach", "Dijkstra 1959"]], says: ['approach can\'t be "Dijkstra 1959", because it has another form.'] },

  // The drawing plan
  { name: "no-problem-line", file: "plan", change: [["problem", GONE], ["shapes", ""]], says: ['The file needs "problem".', "shapes is empty."] },
  { name: "unknown-part", file: "plan", change: [["parts.0.type", "circle"]], says: ['parts[0].type has to be one of dot, box, line, arrow, bar, grid, label, but it\'s "circle".'] },
  { name: "unknown-colour", file: "plan", change: [["looks.check.0.colour", "red"]], says: ['looks.check[0].colour has to be one of waiting, active, seen, result, rejected, but it\'s "red".'] },
  { name: "places-not-shared", file: "plan", change: [["layout.shared", false]], says: ["layout.shared has to be true."] },
  { name: "line-without-an-end", file: "plan", change: [["parts.1.to", GONE]], says: ['parts[1] needs "to", because it\'s a line.'] },
  { name: "arrow-without-direction", file: "plan", change: [["parts.0.type", "arrow"]], says: ['parts[0] needs "heading", because it\'s an arrow.'] },
  { name: "still-thing-that-moves", file: "plan", change: [["parts.0.type", "arrow"], ["parts.0.heading", "movement"]], says: ['parts[0] can\'t point the way it moves, because "example.places" never changes.'] },
  { name: "free-without-places", file: "plan", change: [["layout.type", "free"]], says: ['parts[0] needs "x" and "y", because the layout is "free".'] },
  { name: "column-without-a-row", file: "plan", change: [["layout.type", "grid"], ["parts.0.x", "{column}"]], says: ['parts[0] needs both "x" and "y", its column and its row, or neither.'] },
  { name: "places-in-a-row", file: "plan", change: [["layout.type", "row"], ["parts.0.x", "{x}"], ["parts.0.y", "{y}"]], says: ['parts[0] has "x" or "y", which only the layouts "free" and "grid" use.'] },
  { name: "sentence-missing", file: "plan", change: [["say.finish", GONE]], says: ['say needs "finish", because "looks" has it.'] },
  { name: "sentence-too-long", file: "plan", change: [["say.check", "Now it takes the nearest place and looks around."]], says: ["say.check has 9 words, and at most 8 are allowed."] },
  { name: "open-brace", file: "plan", change: [["say.check", "Checks {place."]], says: ["say.check has a brace without its partner."] },
  { name: "number-without-a-word", file: "plan", change: [["number.many", GONE]], says: ['number needs either "one" and "many", or "percent".'] },
  { name: "part-and-path", file: "plan", change: [["looks.finish.0.part", "place-D"]], says: ['looks.finish[0] needs either "part" or "path".'] },

  // The finished visual: here the plan and the records also have to belong together
  { name: "alone-in-a-comparison", file: "visual", change: [["approaches.1", GONE]], says: ['approaches needs at least two, because the mode is "compare".'] },
  { name: "paper-missing", file: "visual", change: [["approaches.1.paper", "nobody-2020"]], says: ['approaches[1].paper is "nobody-2020", but "papers" doesn\'t have it.'] },
  { name: "unsafe-link", file: "visual", change: [["papers.0.link", "javascript:alert(1)"]], says: ['papers[0].link can\'t be "javascript:alert(1)", because it has another form.'] },
  { name: "bad-record-inside", file: "visual", change: [["approaches.0.record.steps.0.n", 7]], says: ["approaches[0].record.steps[0].n has to be 1, because the steps count up by one."] },
  { name: "another-example", file: "visual", change: [["approaches.1.record.example.to", "C"]], says: ['"a-star" ran on another example than "dijkstra".'] },
  { name: "part-that-does-not-exist", file: "visual", change: [["approaches.1.record.steps.0.facts.place", "Z"]], says: ['"a-star": a look for "check" is about "place-Z", but there is no such part.'] },
  { name: "road-to-nowhere", file: "visual", change: [["approaches.0.record.example.roads.3.1", "E"], ["approaches.1.record.example.roads.3.1", "E"]], says: ['"a-star": the part "road-{0}-{1}" has "to": "place-E", but there is no such part.', '"dijkstra": the part "road-{0}-{1}" has "to": "place-E", but there is no such part.'] },
  { name: "sentence-about-nothing", file: "visual", change: [["plan.say.check", "Checks {city}."]], says: ['"a-star": the sentence for "check" uses {city}, but that step has no such fact.', '"dijkstra": the sentence for "check" uses {city}, but that step has no such fact.'] },
  { name: "amount-shown-as-percentage", file: "visual", change: [["plan.number", { from: "count", percent: "checked" }]], says: ['"a-star": the count isn\'t a percentage, so "number" needs "one" and "many".', '"dijkstra": the count isn\'t a percentage, so "number" needs "one" and "many".'] },
  { name: "percentage-shown-as-amount", file: "visual", change: [["approaches.0.record.units", { count: "percent" }]], says: ['"dijkstra": the count is a percentage, so "number" needs "percent".'] },
  { name: "limit-too-small", file: "visual", change: [["limits.0.most", 3]], says: ['limits[0] doesn\'t allow the example itself, which has 4 entries in "places".'] },
  { name: "setting-that-is-not-there", file: "visual", change: [["movable", [{ setting: "speed", name: "Speed", values: [1, 2, 3], wins: ["dijkstra", "", "a-star"], line: "The winner changes." }]]], says: ['movable[0].setting is "speed", but the records have no such setting.'] },
  { name: "winner-that-never-changes", file: "visual", change: [["approaches.0.record.settings", { bends: 1 }], ["approaches.1.record.settings", { bends: 1 }], ["movable", [{ setting: "bends", name: "Bends", values: [0, 1, 2], wins: ["a-star", "", "a-star"], line: "The winner changes." }]]], says: ["movable[0] has the same winner at every value, so it doesn't belong here."] },
  { name: "winner-from-elsewhere", file: "visual", change: [["approaches.0.record.settings", { bends: 1 }], ["approaches.1.record.settings", { bends: 1 }], ["movable", [{ setting: "bends", name: "Bends", values: [0, 1, 2], wins: ["a-star", "somebody", "dijkstra", ""], line: "The winner changes." }]]], says: ['movable[0].wins has "somebody", but no approach has that id.', "movable[0].wins needs one entry for each value."] },
  { name: "public-left-out", file: "visual", change: [["public", GONE]], says: ['The file needs "public".'] },

  // The Checker's tests
  { name: "no-rule-at-all", file: "sheet", change: [["rules", []]], says: ["rules has 0 entries, and it needs at least 1."] },
  { name: "no-code", file: "sheet", change: [["code", GONE]], says: ['The file needs "code".'] },
  { name: "function-with-a-space", file: "sheet", change: [["rules.0.test", "starts right"]], says: ['rules[0].test can\'t be "starts right", because it has another form.'] },
  { name: "two-rules-in-one", file: "sheet", change: [["rules.1.test", "startsRight"], ["slow.test", "make"]], says: ['code needs "make" for two things at once.', 'code needs "startsRight" for two things at once.'] },
  { name: "list-and-setting-alike", file: "sheet", change: [["settings.0.setting", "roads"]], says: ['settings has "roads", and a list has that name too.'] },
  { name: "limits-upside-down", file: "sheet", change: [["limits.1.least", 27], ["settings.0.least", 0.7]], says: ['limits[1].least can\'t be larger than "most".', 'settings[0].least can\'t be larger than "most".'] },
  { name: "whole-with-a-fraction", file: "sheet", change: [["settings.0.whole", true]], says: ['settings[0] is only for whole numbers, so "least" and "most" have to be whole too.'] },
  { name: "worked-without-an-answer", file: "sheet", change: [["worked.0.result", {}]], says: ["worked[0].result is empty, so it shows nothing."] },
  { name: "slow-for-nothing", file: "sheet", change: [["slow.upTo", [{ list: "places", most: 1 }, { list: "cars", most: 3 }]]], says: ['slow.upTo[0] allows no example at all, because "places" has at least 2 entries.', 'slow.upTo[1].list is "cars", but "limits" doesn\'t have it.'] },
];

function put(value: Json, [first = "", ...rest]: string[], wanted: Json | undefined): Json {
  if (value === null || typeof value !== "object") throw new Error(`There is nothing at ${first}.`);
  const inner = Object.entries(value).map(([name, one]): [string, Json | undefined] => [name, name === first && rest.length > 0 ? put(one, rest, wanted) : one]);
  const others = rest.length > 0 ? inner : inner.filter(([name]) => name !== first);
  const all = rest.length > 0 || wanted === undefined ? others : [...others, [first, wanted] as const];
  const kept = all.flatMap(([name, one]) => (one === undefined ? [] : [[name, one] as const]));
  return Array.isArray(value) ? kept.toSorted(([a], [b]) => Number(a) - Number(b)).map(([, one]) => one) : Object.fromEntries(kept);
}

function broken(file: File, change: Change[] | string): string {
  if (typeof change === "string") return change;
  const start: Json = JSON.parse(good(file));
  return JSON.stringify(change.reduce((value, [path, wanted]) => put(value, path.split("."), wanted), start));
}

for (const { name, file, change } of BROKEN) writeFileSync(here(`broken/${name}.json`), `${broken(file, change)}\n`);
const expected = Object.fromEntries(BROKEN.map(({ name, file, says }) => [name, { file, says }]));
writeFileSync(here("broken.json"), `${JSON.stringify(expected, null, 2)}\n`);
