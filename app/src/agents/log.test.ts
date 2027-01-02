import { expect, test } from "vitest";
import { codeOf, madeOf, UNCLEAR_DRAWINGS } from "../../../tests/copy/made.ts";
import { changes, pieces, rowsOf } from "./diff.ts";
import { expectedOf, factsOf, logOf, modelOf, secondsOf, smallOf, testedOf } from "./log.ts";
import type { Asked, Drawing, Fault, Made } from "./made.ts";
import type { Approach, Run } from "./server.ts";
import { sentBackSays } from "./words.ts";

const [wrong, right, dijkstra] = ["a-star.js, with its mistake", "a-star.js", "dijkstra.js"].map(codeOf);
const approach = (name: string, more: Partial<Approach> = {}): Approach => ({ name, code: "", attempt: 1, state: "passed", tested: 13, dropped: "", ...more });
const run = (more: Partial<Run>): Run => ({ id: "1", concept: "Shortest route", stage: "checking", agent: null, reason: "", number: 2, unit: "", says: "", approaches: [], visual: null, redraw: false, waits_until: null, cost: { requests: 0, paid: 0, rupees: 0 }, ...more });
const fault = (more: Partial<Fault>): Fault => ({ says: "", by: "", expected: "", got: "", wrong: [], ...more });
const asked = (more: Partial<Asked>): Asked => ({ agent: "builders", requests: 2, models: ["nvidia/nemotron-3-ultra-550b-a55b:free"], tokens: 2100, shortest: 9.94, longest: 130.2, seconds: 9.94, wrote: 1045, ...more });
const says = (of: Run, made: Made) => logOf(of, made).map(({ who, what, end, how }) => [who, what, end, how].filter(Boolean).join(" | "));

const twice = run({ stage: "ready", approaches: [approach("A*", { code: right ?? "", attempt: 2 }), approach("Dijkstra", { code: dijkstra ?? "" })] });

test("the log tells what happened, in the order in which it happened", () => {
  expect(says(twice, madeOf(twice))).toEqual([
    "finder | dijkstra-1959 | paper 1",
    "finder | hart-1968 | paper 2",
    "decider | compare | 2 approaches",
    "builders | a-star.js | 106 lines",
    "builders | dijkstra.js | 69 lines",
    "checker | a-star.js | 1 wrong | no",
    "checker | expected 89.2, got 149.6 | sent back | back",
    "checker | dijkstra.js | 13 of 13 | ok",
    "builders | a-star.js, try 2 | 106 lines",
    "checker | a-star.js, try 2 | 13 of 13 | ok",
    "artist | drawing 1 | fits 2 screens",
    "reviewer | drawing 1 | clear | ok",
    "run | ready to watch | done | ok",
  ]);
});

test("the log of a run without a picture has what the Reviewer said, and what came after another try", () => {
  const stopped = run({ stage: "stopped", redraw: true, reason: "Nobody found a picture.", approaches: twice.approaches });
  const made = { ...madeOf(stopped), drawings: UNCLEAR_DRAWINGS };
  expect(says(stopped, made).slice(-3)).toEqual(["artist | drawing 3 | fits 2 screens", "reviewer | It says “places left”, and counts up. | sent back | back", "run | 3 of 3 drawings used | stopped | no"]);
  const last: Drawing = { number: 4, plan: undefined, passed: false, fault: fault({ says: "There is no such part.", by: "artist" }), about: "", old: false };
  const again = { ...made, drawings: [...UNCLEAR_DRAWINGS.map((one) => Object.assign({}, one, { old: true })), last] };
  expect(says(run({ stage: "drawing" }), again).slice(-3)).toEqual(["you | try the drawing again", "artist | drawing 4", "artist | There is no such part. | again | back"]);
  // Somebody who cancelled it knows why
  expect(says(run({ stage: "stopped", reason: "You cancelled it." }), { papers: [], tries: [], drawings: [], asked: [] })).toEqual(["run | You cancelled it. | stopped | no"]);
});

test("code that never ran, a program that is being tested, and whoever is out", () => {
  const [first] = madeOf(twice).tries;
  if (!first) throw new Error("There is no code.");
  const made = (more: Partial<typeof first>): Made => ({ papers: [], drawings: [], asked: [], tries: [{ ...first, ...more }] });
  expect(says(run({}), made({ tested: 0, passed: false, fault: fault({ says: "It never ends." }) }))[1]).toBe("builders | It never ends. | sent back | back");
  expect(says(run({}), made({ tested: 64, passed: null, fault: null }))[1]).toBe("checker | a-star.js | 64 so far");
  expect(says(run({}), made({ tested: 64, passed: false, fault: fault({ says: "No other route is shorter." }) })).slice(1)).toEqual(["checker | a-star.js | wrong | no", "checker | No other route is shorter. | sent back | back"]);
  expect(says(run({ approaches: [approach("A*", { state: "dropped", dropped: "It was wrong." })] }), made({})).at(-1)).toBe("run | A* | out | no");
});

test("the small line has only what was counted or measured", () => {
  const two = [approach("A*"), approach("Dijkstra")];
  const nothing: Made = { papers: [], tries: [], drawings: [], asked: [] };
  for (const stage of ["finding", "deciding", "building", "checking", "drawing", "reviewing", "ready", "stopped"] as const) {
    expect(smallOf(run({ stage }), undefined)).toEqual([]);
    expect(smallOf(run({ stage }), nothing), stage).toEqual([]);
  }
  const made = { ...madeOf(twice), asked: [asked({})] };
  expect(smallOf(run({ stage: "finding" }), made)).toEqual(["1959 and 1968"]);
  expect(smallOf(run({ stage: "finding" }), { ...made, papers: [1985, 1985, 2017, null, 1999].map((year) => ({ title: "", authors: [], year })) })).toEqual(["1985 to 2017"]);
  expect(smallOf(run({ stage: "deciding", approaches: two }), made)).toEqual(["2 of at most 4"]);
  expect(smallOf(run({ stage: "building", approaches: two }), made)).toEqual(["nemotron-3-ultra-550b-a55b"]);
  expect(smallOf(run({ stage: "building", approaches: twice.approaches }), made)).toEqual(["9.9 s", "1,045 tokens"]);
  expect(smallOf(run({ approaches: [approach("A*", { state: "failed" })] }), made)).toEqual(["expected 89.2, got 149.6"]);
  expect(smallOf(run({ stage: "reviewing" }), made)).toEqual(["drawing 1 of 3"]);
  const stopped = { ...made, drawings: UNCLEAR_DRAWINGS };
  expect(smallOf(run({ stage: "stopped", cost: { requests: 18, paid: 0, rupees: 0 } }), stopped)).toEqual(["18 requests", "3 drawings", "₹0"]);
  expect(smallOf(run({ stage: "stopped", cost: { requests: 1, paid: 1, rupees: 4.8 } }), stopped)).toEqual(["1 request", "3 drawings", "₹4.80 for Haiku"]);
  expect(smallOf(run({ stage: "stopped" }), stopped)).toEqual(["3 drawings"]);
});

test("the facts of each agent, with and without a model", () => {
  const made = madeOf(twice);
  expect(factsOf(twice, made)).toEqual({
    sum: [["39", "examples"], ["3", "tries"], ["6", "agents"]],
    models: [],
    agents: [["Finder", "2 papers"], ["Decider", "2 approaches"], ["Builders", "3 tries"], ["Checker", "39 examples"], ["Artist", "1 drawing"], ["Reviewer", "1 drawing"]].map(([name, did]) => ({ name, did, requests: "", took: "" })),
  });
  const paid = factsOf({ ...twice, cost: { requests: 11, paid: 2, rupees: 4.79 } }, { ...made, asked: [asked({}), asked({ agent: "checker", requests: 1, shortest: 41, longest: 41 })] });
  expect(paid.sum).toEqual([["11", "requests"], ["₹4.79", "cost"], ["6", "agents"]]);
  expect(paid.models).toEqual(["nvidia/nemotron-3-ultra-550b-a55b:free"]);
  expect(paid.agents.slice(2, 4)).toEqual([{ name: "Builders", did: "3 tries", requests: "2 requests", took: "9.9 to 130 s" }, { name: "Checker", did: "39 examples", requests: "1 request", took: "41 s" }]);
});

test("short words for exact values", () => {
  expect([0.44, 9.96, 10.4, 1300].map(secondsOf)).toEqual(["0.4", "10", "10", "1,300"]);
  expect(["nvidia/nemotron:free", "claude-haiku"].map(modelOf)).toEqual(["nemotron", "claude-haiku"]);
  expect([expectedOf(null), expectedOf(fault({ expected: "1" })), expectedOf(fault({ expected: "[1,2,3,4,5,6,7,8]", got: "[1,2,3,4,5,6,8,7]" }))]).toEqual(["", "", ""]);
  const tested = (passed: boolean | null, of: number, which: number[] = []) => testedOf({ passed, tested: of, fault: fault({ wrong: which }) });
  expect([tested(true, 1202), tested(false, 202, [1, 9]), tested(false, 202), tested(null, 20), tested(true, 0)]).toEqual(["1,202 of 1,202", "2 of 202 wrong", "", "", ""]);
  expect([sentBackSays(3, 3), sentBackSays(2, 2), sentBackSays(1, 1), sentBackSays(3, 2), sentBackSays(0, 0)]).toEqual(["The Reviewer sent back all three drawings.", "The Reviewer sent back both drawings.", "The Reviewer sent back the drawing.", undefined, undefined]);
});

test("a second version shows what it changed, and the whole code too", () => {
  const near = changes(wrong ?? "", right ?? "", true);
  expect(near.map(({ how }) => how)).toEqual(["", "old", "fresh", "", "gap"]);
  expect(near[1]?.text).toContain("if (!(neighbor in fScore))");
  const whole = changes(wrong ?? "", right ?? "", false);
  expect(whole.filter(({ how }) => how !== "old").map(({ text, n }) => [text, n])).toEqual(rowsOf(right ?? "").map(({ text, n }) => [text, n]));
  expect(changes("a\nb", "a\nb", true)).toEqual([]);
  expect(changes("", "x", false).map(({ text, how }) => [text, how])).toEqual([["", "old"], ["x", "fresh"]]);
});

test("a row of code keeps every letter, and its words and notes are known", () => {
  for (const code of [wrong, dijkstra]) for (const line of (code ?? "").split("\n")) expect(pieces(line).map(({ text }) => text).join("")).toBe(line);
  expect(pieces('return of("//x"); // done')).toEqual([{ text: "return", is: "key" }, { text: " ", is: "" }, { text: "of", is: "key" }, { text: '("//x"); ', is: "" }, { text: "// done", is: "note" }]);
});
