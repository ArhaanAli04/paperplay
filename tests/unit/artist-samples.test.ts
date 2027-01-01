/** The Artist learns from the samples in its instructions, so each of them has to work with a real record. */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { fits, readPlan } from "../../player/formats/check.ts";
import { problems } from "../../player/server/try.ts";
import { MADE } from "../draw/made.ts";

const said = readFileSync(new URL("../../agents/paperplay_agents/prompts/artist-write-system.md", import.meta.url), "utf8");
const samples = [...said.matchAll(/```json\n(.*?)```/gs)].map(([, plan = ""]) => plan);

it.each([MADE.search, MADE.memory, MADE.leader].map((make, i) => [make().title, make, i] as const))("the sample for “%s” draws it", (_, make, i) => {
  const { shown } = make();
  const plan = readPlan(samples[i] ?? "");
  if (!plan.ok) throw new Error(plan.problems.join(" "));
  expect(fits(plan.value, shown.map(({ record }) => record))).toEqual([]);
  expect(problems({ plan: plan.value, approaches: shown })).toEqual([]);
});

it("has no number of its own in any text, as the instructions ask", () => {
  expect(samples).toHaveLength(3);
  for (const sample of samples) {
    const { problem, shapes, say, number } = JSON.parse(sample);
    expect(JSON.stringify([problem, shapes, say, number]).replaceAll(/\{[^{}]+\}/g, "")).not.toMatch(/\d/);
  }
});
