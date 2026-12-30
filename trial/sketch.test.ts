import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { findJson } from "./answers.ts";
import { conceptBy } from "./concepts/index.ts";
import { judge } from "./judge.ts";
import { coloursAt, type DrawingPlan, heading, sheet } from "./sketch.ts";
import type { StepRecord } from "./types.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

async function handMade(id: string): Promise<{ plan: DrawingPlan; records: StepRecord[] }> {
  const concept = conceptBy(id);
  const found = findJson(read(`../tests/saved-answers/trial/plan-${id}.txt`));
  const verdicts = await Promise.all(concept.approaches.map(({ id: approach }) => judge(concept, approach, read(`hand/${approach}.js`), 1)));
  return {
    plan: (found.ok ? found.value : {}) as unknown as DrawingPlan,
    records: verdicts.flatMap(({ record }) => (record ? [record] : [])),
  };
}

test("only the route that was found lights up at the end", async () => {
  const { plan, records } = await handMade("route");
  const record = records[0] as StepRecord;
  const { route } = record.result as { route: string[] };
  const colours = [...coloursAt(plan, record, record.steps.length)].filter(([, colour]) => colour === "result").map(([id]) => id);
  expect(colours.filter((id) => id.startsWith("place-")).toSorted()).toEqual(route.map((name) => `place-${name}`).toSorted());
  expect(colours.filter((id) => id.startsWith("road-"))).toHaveLength(route.length - 1);
});

test("what is active in one step is only seen in the next", () => {
  const step = (n: number, word: string) => ({ n, kind: "look", facts: { word }, count: n });
  const words = [{ word: "a" }, { word: "b" }];
  const record: StepRecord = { version: 1, approach: "x", example: { words }, settings: {}, steps: [step(1, "a"), step(2, "b")], result: {} };
  const plan: DrawingPlan = {
    parts: [{ id: "word-{word}", type: "bar", for: "example.words" }],
    layout: { type: "row" },
    looks: { look: [{ part: "word-{word}", colour: "active" }] },
    say: {},
    number: { label: "" },
  };
  expect(Object.fromEntries(coloursAt(plan, record, 2))).toEqual({ "word-a": "seen", "word-b": "active" });
});

test("an arrow points the way it moves, also across the edge and when it has stopped", () => {
  const step = (n: number, x: number, y: number) => ({ n, kind: "move", facts: { birds: [{ id: 0, x, y }] }, count: n });
  const last = { n: 4, kind: "finish", facts: {}, count: 3 };
  const steps = [step(1, 5, 5), step(2, 5, 9), step(3, 5, 1), last];
  const record: StepRecord = { version: 1, approach: "x", example: { size: 10 }, settings: {}, steps, result: {} };
  const plan: DrawingPlan = {
    parts: [{ id: "bird-{id}", type: "arrow", for: "step.birds", x: "{x}", y: "{y}" }],
    layout: { type: "free" },
    looks: {},
    say: {},
    number: { label: "" },
  };
  expect([1, 2, 3, 4].map((n) => heading(plan, record, n, "bird-0"))).toEqual([90, 90, 90, 90]);
});

test("every concept gets a sheet with both methods at three moments", { timeout: 30_000 }, async () => {
  for (const id of ["route", "next-word", "birds"]) {
    // oxlint-disable-next-line no-await-in-loop
    const { plan, records } = await handMade(id);
    const svg = sheet(conceptBy(id), plan, records, "A < B");
    expect(svg.match(/<g transform/g)).toHaveLength(6);
    expect(svg).toContain("A &lt; B");
    expect(svg).not.toMatch(/NaN|undefined|\{/);
  }
});
