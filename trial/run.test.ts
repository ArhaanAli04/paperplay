import { mkdirSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { findCode, planFrom, readingFrom, realQuotes } from "./answers.ts";
import { concepts } from "./concepts/index.ts";
import { mistakes, plant } from "./mistakes.ts";
import { type Answer, RunStops, type Question } from "./model.ts";
import { type Order, paidSoFar, Run } from "./run.ts";
import type { Facts, StepRecord } from "./types.ts";

const file = (name: string) => readFileSync(new URL(name, import.meta.url), "utf8");
const saved = (name: string) => file(`../tests/saved-answers/trial/${name}.txt`);
const fence = (code: string) => `I found it.\n\n\`\`\`js\n${code}\n\`\`\`\n`;
const good = (text: string): Answer => ({ outcome: "ok", text, tokensIn: 1, tokensOut: 1, usd: 0, seconds: 1, requests: 1 });
const paper = (id: string) => ({ id, title: id, text: "Once: a short passage that is copied from the made-up paper. The end." });
const order: Order = {
  run: "day03-test",
  mode: "trial",
  provider: "openrouter",
  model: "made/up:free",
  concepts: concepts.map((concept) => concept.id),
  dailyLimit: 45,
  paidUpToUsd: 0,
};

/** Reads well, gets every method wrong at first, then right, and needs two tries for each drawing plan. */
function madeUpModel(limit = Infinity) {
  const asked: Question[] = [];
  return {
    asked,
    ask: async (question: Question) => {
      if (asked.length >= limit) throw new RunStops("the day is over");
      asked.push(question);
      const [concept = "", approach = "", job = ""] = question.id.split("/");
      if (job === "read") return good(saved("reading"));
      if (approach === "draw") return good("I'd use dots.");
      if (approach === "draw-repair") return good(saved(`plan-${concept}`));
      const code = file(`hand/${approach}.js`);
      const mistake = mistakes.find((one) => one.approach === approach);
      return good(fence(job === "write-1" && mistake ? plant(code, mistake) : code));
    },
  };
}

test("the whole kit works from the paper to the drawing plan", { timeout: 60_000 }, async () => {
  const folder = mkdtempSync(join(tmpdir(), "trial-"));
  const model = madeUpModel();
  for (const step of ["ask", "test", "ask", "test", "ask", "test", "draw"] as const) {
    // Each job on GitHub starts from what the one before it saved
    const run = new Run(folder, order);
    if (step === "ask") await run.ask(model, paper);
    else if (step === "test") await run.test();
    else await run.draw(model);
  }
  const run = new Run(folder, order);
  expect(run.open()).toBe(0);
  expect(Object.values(run.state.approaches).map(({ tries, realQuotes: real }) => [tries.map((one) => one.right), real])).toEqual(
    Array.from({ length: 6 }, () => [[false, true], 1]),
  );
  expect(Object.values(run.state.plans).every((one) => one.plan)).toBe(true);
  // 6 papers read, 12 programs, and 3 plans that each had to be asked for twice
  expect(model.asked).toHaveLength(24);
  const second = model.asked.find((question) => question.id === "route/dijkstra/write-2")?.prompt ?? "";
  expect(second).toContain("What the tests found:\n- The route");
  expect(readdirSync(join(folder, "birds")).toSorted()).toEqual([
    "reynolds-1.js",
    "reynolds-1.test.json",
    "reynolds-2.js",
    "reynolds-2.test.json",
    "reynolds.record.json",
    "vicsek-1.js",
    "vicsek-1.test.json",
    "vicsek-2.js",
    "vicsek-2.test.json",
    "vicsek.record.json",
  ]);
  expect(readFileSync(join(folder, "summary.md"), "utf8")).toContain("| Shortest route | Dijkstra | 1 of 1 | yes | 2 | 1. The route");
});

test("a run that hits the day's limit saves its place and carries on", async () => {
  const folder = mkdtempSync(join(tmpdir(), "trial-"));
  const small = { ...order, concepts: ["next-word"] };
  await new Run(folder, small).ask(madeUpModel(2), paper);
  expect(new Run(folder, small).state.stopped).toBe("the day is over");
  const later = madeUpModel();
  await new Run(folder, small).ask(later, paper);
  expect(later.asked.map((question) => question.id)).toEqual(["next-word/nucleus/read", "next-word/nucleus/write-1"]);
  expect(new Run(folder, small).state.stopped).toBeUndefined();
  expect(() => new Run(folder, { ...small, model: "another:free" })).toThrow("needs a new name");
});

test("three wrong versions are the end, and code that's missing counts as a try", async () => {
  const folder = mkdtempSync(join(tmpdir(), "trial-"));
  const small = { ...order, concepts: ["next-word"] };
  const stubborn = { ask: async ({ id }: Question) => good(id.endsWith("read") ? saved("reading") : "I can't write code.") };
  for (let i = 0; i < 5; i++) {
    await new Run(folder, small).ask(stubborn, paper);
    await new Run(folder, small).test();
  }
  const { approaches } = new Run(folder, small).state;
  expect(approaches["top-k"]?.tries).toHaveLength(3);
  expect(approaches["top-k"]?.tries[2]?.problems?.[0]).toContain("no code block");
});

const step = (kind: string, facts: Facts) => ({ n: 1, kind, facts, count: 1 });
const records: StepRecord[] = [
  {
    version: 1,
    approach: "x",
    example: { places: [{ name: "A", x: 1, y: 2 }], roads: [["A", "B", 3]] },
    settings: {},
    steps: [step("check", { place: "A" }), step("finish", { route: ["A", "B"], length: 3 })],
    result: {},
  },
];

test("a drawing plan may only use what is really there", () => {
  const says = (change: string, to: string) => {
    const plan = planFrom(saved("plan-route").replace(change, to), ["check", "finish"], records);
    return plan.ok ? "fine" : plan.problem;
  };
  expect(says("", "")).toBe("fine");
  expect(says('"example.places"', '"places"')).toContain('"places" isn\'t one');
  expect(says('"{x}"', '"{left}"')).toContain('uses {left}, but the entries of example.places in "x" have no such field');
  expect(says('"part": "place-{place}"', '"part": "place-{town}"')).toContain("{town}, but that step has no such fact");
  expect(says('"part": "place-{place}"', '"part": "corner-{place}"')).toContain("fits no part");
  expect(says('"{route}"', '"{length}"')).toContain("one fact that is a list");
  expect(says('"x": "{x}", ', "")).toContain('needs "x" and "y"');
});

test("answers in the wrong shape are turned down with a reason", () => {
  expect(readingFrom('{"problem": "x"}')).toEqual({ ok: false, problem: '"idea" has to be a sentence.' });
  expect(readingFrom("no")).toMatchObject({ ok: false });
  expect(findCode("```js\nfunction method() {}\n```")).toEqual({ ok: true, value: "function method() {}" });
  const plan = (change: string, to: string) => planFrom(saved("plan-route").replace(change, to), ["check", "finish"], records);
  expect(plan('"dot"', '"circle"')).toMatchObject({ problem: expect.stringContaining("doesn't exist") });
  expect(plan('"seen"', '"green"')).toMatchObject({ problem: 'The colour "green" doesn\'t exist.' });
  expect(plan('"from": "count"', '"from": "length"')).toMatchObject({ problem: expect.stringContaining('"from": "count"') });
  expect(plan("Route found.", "Now it has finally found the very best route.")).toMatchObject({ problem: expect.stringContaining("eight words") });
  expect(plan("Checks {place}.", "Checks {town}.")).toMatchObject({ problem: expect.stringContaining("{town}") });
});

test("a long quote is cut, and a made-up one isn't counted", () => {
  const long = JSON.stringify({ ...JSON.parse(saved("reading").split("```json")[1]?.split("```")[0] ?? "{}"), quotes: [Array(90).fill("word").join(" ")] });
  const reading = readingFrom(long);
  expect(reading.ok && reading.value.quotes[0]?.split(" ")).toHaveLength(40);
  const text = "The path of rninimum total length between two given nodes P and Q is wanted here.";
  expect(realQuotes(["path of minimum total length between two given nodes P and Q", "something the paper never said at all"], text)).toBe(1);
});

test("what was paid is added up over every saved run", () => {
  const runs = mkdtempSync(join(tmpdir(), "trial-"));
  expect(paidSoFar(join(runs, "none"))).toBe(0);
  const entry = { ...good(""), provider: "anthropic" as const, model: "x", at: "", system: "", prompt: "" };
  const first = new Run(join(runs, "one"), order);
  first.saveRequest({ ...entry, id: "route/draw", usd: 0.01 });
  first.saveRequest({ ...entry, id: "route/draw", usd: 0.02 });
  new Run(join(runs, "two"), order).saveRequest({ ...entry, id: "route/draw", usd: 0.04 });
  mkdirSync(join(runs, "three"));
  expect(paidSoFar(runs)).toBeCloseTo(0.07, 9);
});

test("the summary adds up requests, tokens and time for each job", () => {
  const folder = mkdtempSync(join(tmpdir(), "trial-"));
  const run = new Run(folder, order);
  const entry = { ...good(""), provider: "openrouter" as const, model: order.model, at: "", system: "", prompt: "" };
  run.saveRequest({ ...entry, id: "birds/reynolds/write-1", requests: 2, tokensIn: 100, tokensOut: 40, seconds: 1.4 });
  run.saveRequest({ ...entry, id: "birds/vicsek/write-1", requests: 1, tokensIn: 10, tokensOut: 5, seconds: 2.1 });
  run.saveRequest({ ...entry, id: "birds/draw-repair", requests: 1, tokensIn: 7, tokensOut: 3, seconds: 1 });
  expect(run.summary()).toContain("| How birds flock | write | 3 | 110 | 45 | 4 | $0.0000 |");
  expect(run.summary()).toContain("| How birds flock | draw | 1 | 7 | 3 | 1 | $0.0000 |");
});
