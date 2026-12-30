import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { conceptBy } from "../../trial/concepts/index.ts";
import { judge } from "../../trial/judge.ts";
import type { StepRecord } from "../../trial/types.ts";

const folder = new URL("../known-concepts/", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, folder), "utf8");
const known = readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? [entry.name] : []));

test("the three concepts of the trial are here", () => {
  expect(known.toSorted()).toEqual(["birds", "next-word", "route"]);
});

describe.concurrent.each(known)("%s", (id) => {
  const about: { title: string; units?: Record<string, "percent">; approaches: { id: string; name: string; paper: { link: string } }[] } = JSON.parse(read(`${id}/about.json`));

  test("says what it is, with a paper for each approach", () => {
    const concept = conceptBy(id);
    expect(about.title).toBe(concept.title);
    expect(about.approaches.map(({ id: approach, name }) => [approach, name])).toEqual(concept.approaches.map((one) => [one.id, one.name]));
    for (const { paper } of about.approaches) expect(paper.link).toMatch(/^https:\/\//);
  });

  test.each(about.approaches.map((one) => one.id))("%s is right, and gives the saved record again", { timeout: 30_000 }, async (approach) => {
    const verdict = await judge(conceptBy(id), approach, read(`${id}/${approach}.js`));
    expect(verdict.problems).toEqual([]);
    const saved: StepRecord = JSON.parse(read(`${id}/${approach}.record.json`));
    // What a number means comes from the concept, not from the code
    expect(about.units ? { ...verdict.record, units: about.units } : verdict.record).toEqual(saved);
  });
});
