import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { concepts, conceptBy } from "./concepts/index.ts";
import { judge } from "./judge.ts";
import { mistakes, plant } from "./mistakes.ts";

const hand = (approach: string) => readFileSync(new URL(`hand/${approach}.js`, import.meta.url), "utf8");

describe.concurrent("the correct methods, made by hand, pass", () => {
  for (const concept of concepts) {
    for (const approach of concept.approaches) {
      test(`${concept.title}: ${approach.name}`, { timeout: 30_000 }, async () => {
        const verdict = await judge(concept, approach.id, hand(approach.id));
        expect(verdict.problems).toEqual([]);
        expect(verdict.right).toBe(true);
        expect(verdict.record?.steps.length).toBeGreaterThan(2);
      });
    }
  }
});

test("there are five planted mistakes for each concept", () => {
  for (const concept of concepts) expect(mistakes.filter((one) => one.concept === concept.id)).toHaveLength(5);
});

describe.concurrent("every planted mistake is caught", () => {
  for (const mistake of mistakes) {
    test(`${mistake.approach} ${mistake.what}`, { timeout: 30_000 }, async () => {
      const verdict = await judge(conceptBy(mistake.concept), mistake.approach, plant(hand(mistake.approach), mistake));
      expect(verdict.right).toBe(false);
      // Caught by the check itself, not only because the planted code breaks down
      const seen = verdict.problems.filter((problem) => !/^It stopped with an error|sandbox/.test(problem));
      expect(seen.length).toBeGreaterThan(0);
      expect(verdict.problems[0]?.length).toBeGreaterThan(20);
    });
  }
});
