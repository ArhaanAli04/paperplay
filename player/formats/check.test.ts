import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { type Checked, fits, readPlan, readRecord, readSheet, readVisual } from "./check.ts";
import { made } from "./make.ts";

const tests = new URL("../../tests/", import.meta.url);
const file = (path: string) => readFileSync(new URL(path, tests), "utf8");
const readers = { record: readRecord, plan: readPlan, visual: readVisual, sheet: readSheet };

function good<T>(checked: Checked<T>): T {
  if (!checked.ok) throw new Error(checked.problems.join(" "));
  return checked.value;
}

test("what is made from the definitions is up to date", () => {
  // If this fails, run: node player/formats/make.ts
  for (const { path, text } of made()) expect(readFileSync(path, "utf8")).toBe(text);
});

describe("good files", () => {
  test.each(["record", "plan", "visual", "sheet"] as const)("the four places, %s", (kind) => {
    expect(readers[kind](file(`formats/good/four-places.${kind}.json`))).toMatchObject({ ok: true });
  });

  test.each(readdirSync(new URL("known-concepts", tests), { withFileTypes: true }).flatMap((one) => (one.isDirectory() ? [one.name] : [])))(
    "the plan of %s fits its records",
    (concept) => {
      const about: { approaches: { id: string }[] } = JSON.parse(file(`known-concepts/${concept}/about.json`));
      const records = about.approaches.map(({ id }) => good(readRecord(file(`known-concepts/${concept}/${id}.record.json`))));
      expect(records.length).toBeGreaterThan(1);
      expect(fits(good(readPlan(file(`known-concepts/${concept}/plan.json`))), records)).toEqual([]);
    },
  );
});

describe("broken files", () => {
  const broken: Record<string, { file: keyof typeof readers; says: string[] }> = JSON.parse(file("formats/broken.json"));

  test("every one has its answer", () => {
    expect(readdirSync(new URL("formats/broken", tests)).toSorted()).toEqual(Object.keys(broken).map((name) => `${name}.json`).toSorted());
    expect(Object.keys(broken).length).toBeGreaterThanOrEqual(20);
  });

  test.each(Object.entries(broken))("%s", (name, { file: kind, says }) => {
    expect(readers[kind](file(`formats/broken/${name}.json`))).toEqual({ ok: false, problems: says });
  });

  test("larger than 1 MB", () => {
    const large = file("formats/good/four-places.record.json").replace('"settings": {}', `"settings": { "words": "${"ä".repeat(500_000)}" }`);
    expect(readRecord(large)).toEqual({ ok: false, problems: ["The file is larger than 1 MB."] });
  });

  test("not more than twenty problems at once", () => {
    const steps = Array.from({ length: 30 }, () => ({}));
    const answer = readRecord(JSON.stringify({ version: 1, approach: "a", example: {}, settings: {}, steps, result: {} }));
    expect(answer.ok ? [] : answer.problems).toHaveLength(21);
    expect(answer.ok ? "" : answer.problems.at(-1)).toBe("And 100 more.");
  });
});

test("a plan for no record at all", () => {
  expect(fits(good(readPlan(file("formats/good/four-places.plan.json"))), [])).toEqual(["There is no step record."]);
});
