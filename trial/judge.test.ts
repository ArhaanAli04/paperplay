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

test("nearer birds may count more, as the paper says", { timeout: 30_000 }, async () => {
  const closer = hand("reynolds")
    .replace("near++;", "const weight = 1 / distance ** 2;\n        near += weight;")
    .replace("other.vx - me.vx", "weight * (other.vx - me.vx)")
    .replace("other.vy - me.vy", "weight * (other.vy - me.vy)")
    .replace("centre[0] += dx", "centre[0] += weight * dx")
    .replace("centre[1] += dy", "centre[1] += weight * dy");
  expect(closer.match(/weight/g)).toHaveLength(6);
  expect((await judge(conceptBy("birds"), "reynolds", closer)).problems).toEqual([]);
});

test("mistakes that a real model made are caught", { timeout: 30_000 }, async () => {
  const birds = conceptBy("birds");
  const wrong = [
    ["avoid[0] -=", "avoid[0] +=", '"avoid" is'],
    ["other.vx - me.vx", "other.vx", '"match" is'],
    ["let vx = me.vx +", "let vx = me.vx + 0.1 +", "The old speed plus"],
  ] as const;
  for (const [right, planted, says] of wrong) {
    const code = hand("reynolds").replace(right, planted);
    expect((await judge(birds, "reynolds", code)).problems.join("\n")).toContain(says);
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
