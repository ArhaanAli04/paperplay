import { randomFrom } from "../random.ts";
import type { Concept, Example, StepRecord } from "../types.ts";
import { checkFrame, isFacts, isNumber, near, show } from "./common.ts";

type Words = { words: { word: string; chance: number }[] };
type Settings = { k: number; p: number };

const LIST = ["the park", "school", "the shops", "bed", "work", "Paris", "the moon", "jail", "cheese", "a friend", "the sea", "sleep"];

/** Chances are whole thousandths that differ, and p lies between two of them, so no result hangs on rounding. */
function sentence(seed: number, howMany: number): Example {
  const random = randomFrom(seed);
  const parts = new Set<number>();
  while (parts.size < howMany) parts.add(1 + Math.floor(random() ** 3 * 400));
  const raw = [...parts];
  const sum = raw.reduce((a, b) => a + b, 0);
  const chances = raw.map((part) => Math.max(1, Math.floor((part * 1000) / sum)));
  const largest = chances.indexOf(Math.max(...chances));
  chances[largest] = (chances[largest] ?? 0) + 1000 - chances.reduce((a, b) => a + b, 0);
  if (new Set(chances).size < chances.length) return sentence(seed + 100_000, howMany);
  const words = chances.map((chance, i) => ({ word: LIST[i] ?? `word ${i}`, chance: chance / 1000 }));
  return {
    input: { words },
    settings: { k: 1 + Math.floor(random() * 6), p: (300 + Math.floor(random() * 680) + 0.5) / 1000 },
    seed,
  };
}

function check(approach: string, record: StepRecord, seed: number): string[] {
  const problems = checkFrame(record, "look");
  if (problems.length > 0 || !isFacts(record.result)) return problems;
  const { words } = record.example as unknown as Words;
  const { k, p } = record.settings as unknown as Settings;
  const ranked = words.toSorted((a, b) => b.chance - a.chance);

  // The known answer, straight from each paper's rule
  const right =
    approach === "top-k"
      ? ranked.slice(0, k)
      : ranked.slice(0, 1 + ranked.findIndex((_, i) => ranked.slice(0, i + 1).reduce((sum, one) => sum + one.chance, 0) >= p));
  const total = right.reduce((sum, one) => sum + one.chance, 0);

  const { kept, chances, picked } = record.result;
  const names = right.map((one) => one.word);
  if (JSON.stringify(kept) !== JSON.stringify(names)) {
    const rule = approach === "top-k" ? `k is ${k}` : `p is ${p}`;
    problems.push(`It kept ${show(kept)}, but with this rule (${rule}) it has to keep ${show(names)}, most likely first.`);
    return problems;
  }
  if (!Array.isArray(chances) || chances.length !== right.length || !right.every((one, i) => near(chances[i] as number, one.chance / total))) {
    problems.push(`The chances of the kept words have to be scaled so that they add up to 1. They are ${show(chances)}.`);
  }
  const point = randomFrom(seed)();
  let sum = 0;
  const pick = right.find((one) => (sum += one.chance / total) > point) ?? right.at(-1);
  if (picked !== pick?.word) problems.push(`It picked ${show(picked)}, but the random number ${show(point)} falls on ${show(pick?.word)}.`);

  const looks = record.steps.slice(0, -1);
  let running = 0;
  for (const [i, step] of looks.entries()) {
    const word = right[i];
    running += word?.chance ?? 0;
    if (!word || step.facts.word !== word.word || !near(step.facts.chance as number, word.chance)) {
      problems.push(`Step ${step.n} looks at ${show(step.facts.word)}, but the method looks at ${show(word?.word ?? "nothing more")} there.`);
      break;
    }
    if (!isNumber(step.facts.total) || !near(step.facts.total, running)) {
      problems.push(`Step ${step.n} says the total is ${show(step.facts.total)}, but it is ${show(running)}.`);
    }
    if (step.count !== i + 1) problems.push(`Step ${step.n} has the count ${step.count}, but ${i + 1} words are kept.`);
  }
  if (looks.length < right.length) problems.push(`It recorded ${looks.length} words, but it kept ${right.length}.`);
  if (record.steps.at(-1)?.count !== right.length) problems.push("The count of the last step has to be the number of words kept.");
  return problems;
}

export const nextWord: Concept = {
  id: "next-word",
  title: "How a chatbot picks its next word",
  problem: "A language model gives every possible next word a chance. Decide which words may be picked at all, then pick one.",
  oneStep: "One step is one word kept, starting with the most likely one.",
  contract: `The example is { words: [{ word, chance }] }. The list is in no special order. The chances add up to 1, and no two are the same.
The settings are { k, p }. Use only the one that this method needs.

Record these steps:
- "look", for each word that is kept, most likely first, with the facts { word, chance, total }. "total" is the sum of the chances kept so far, this word included. Record nothing for words that aren't kept.
- "finish", once, as the last step, with the facts { kept, chances, picked }. "kept" is the list of kept words, most likely first. "chances" are their chances after they were scaled to add up to 1 again. "picked" is the word that was picked.

To pick, call random() exactly once. Go through the kept words, most likely first, and add up their scaled chances. The first word where the sum is greater than the random number is picked.
If there are fewer words than the method would keep, keep them all.
"count" is the number of words kept so far. The last step repeats it.
Return the same object as the facts of "finish".`,
  kinds: ["look", "finish"],
  countMeans: "words kept",
  approaches: [
    { id: "top-k", name: "Top-k", paper: "fan-2018", facts: "" },
    { id: "nucleus", name: "Nucleus", paper: "holtzman-2019", facts: "" },
  ],
  show: {
    input: {
      words: [
        { word: "work", chance: 0.08 },
        { word: "the park", chance: 0.3 },
        { word: "cheese", chance: 0.01 },
        { word: "school", chance: 0.22 },
        { word: "Paris", chance: 0.05 },
        { word: "the shops", chance: 0.16 },
        { word: "jail", chance: 0.03 },
        { word: "bed", chance: 0.11 },
        { word: "the moon", chance: 0.04 },
      ],
    },
    settings: { k: 3, p: 0.895 },
    seed: 7,
  },
  examples: (howMany) => Array.from({ length: howMany }, (_, i) => sentence(2000 + i, 2 + (i % 11))),
  check,
};
