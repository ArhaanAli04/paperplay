/**
 * Tests one method on one example: the example is made, the method runs on it, and the Checker's rules look at the record.
 * The test's code is AI-written too, so it also runs in the box. The method and the test never share one: each time, the
 * box is a new one, and only checked values go from one to the other.
 *
 * It only says what happened. Whether the method or the test is at fault is decided in agents/paperplay_agents/checks.py.
 */
import { type Json, readRecord } from "../player/formats/check.ts";
import type { Facts, StepRecord, UpTo } from "../player/formats/types.ts";
import type { Box, Said, Why } from "./box.ts";

export interface Tests {
  approach: string;
  /** The code of the method, and the code of its tests. */
  method: string;
  tests: string;
  /** The names of the functions that hold a rule. */
  rules: string[];
  /** The slow way to the same answer is only for examples that are this small. Not every test has one. */
  slow?: { test: string; upTo: UpTo[] };
}

/** Either sizes, from which the test's code makes an example, or an example that is ready. */
export type Question = { seed: number } & ({ sizes: Facts } | { example: Facts; settings: Facts });

export interface Tested {
  example: Facts;
  settings: Facts;
  /** What the method gave back, or why there's no record. */
  method: { result: Facts } | { why: Why; problems: string[] };
  /** How long the method itself took. */
  seconds: number;
  /** One for each rule. There's none if the method has no record. */
  rules: Said[];
  /** What the slow version says the result has to be. */
  slow?: Json;
}

/** The test itself doesn't work, whatever the method does. */
export interface Broken {
  broken: string;
}

export const functionsOf = ({ rules, slow }: Tests) => ["make", ...rules, ...(slow ? [slow.test] : [])];

/** So that an example and the method on it don't start from the same random numbers. */
const MAKER = 0x5eed_0000;

export async function testOne(box: Box, tests: Tests, question: Question): Promise<Tested | Broken> {
  const { seed } = question;
  const made = "sizes" in question ? await make(box, tests, question.sizes, seed) : question;
  if ("broken" in made) return made;
  const { example, settings } = made;

  const known: Pick<Tested, "example" | "settings" | "slow"> = { example, settings };
  if (tests.slow?.upTo.every(({ list, most }) => lengthOf(example[list]) <= most)) {
    const said = await askOne(box, tests.tests, tests.slow.test, [example, settings], seed);
    if ("error" in said) return { broken: `${tests.slow.test}: ${said.error}` };
    known.slow = said.value;
  }

  const began = performance.now();
  const answer = await box.run(tests.method, { example, settings, seed });
  const seconds = (performance.now() - began) / 1000;
  if (!answer.ok) return { ...known, seconds, method: { why: answer.why, problems: [answer.problem] }, rules: [] };
  const back: Partial<StepRecord> | null = JSON.parse(answer.answer);
  const record = readRecord(JSON.stringify({ version: 1, approach: tests.approach, example, settings, seed, steps: back?.steps, result: back?.result }));
  if (!record.ok) return { ...known, seconds, method: { why: "record", problems: record.problems }, rules: [] };

  const { value } = record;
  // The parts of a record are JSON, but its type has names, and JSON's has none
  const plain: Json = JSON.parse(JSON.stringify(value));
  const all = await box.ask(tests.tests, { values: [plain], calls: tests.rules.map((name) => ({ name, takes: [0] })), seed });
  const rules: Said[] = all.ok ? JSON.parse(all.answer) : tests.rules.map(() => ({ error: all.problem }));
  return { ...known, seconds, method: { result: value.result }, rules };
}

async function make(box: Box, tests: Tests, sizes: Facts, seed: number): Promise<{ example: Facts; settings: Facts } | Broken> {
  const said = await askOne(box, tests.tests, "make", [sizes], (seed ^ MAKER) >>> 0);
  if ("error" in said) return { broken: `make: ${said.error}` };
  const { value } = said;
  if (isFacts(value) && isFacts(value["example"]) && isFacts(value["settings"])) return { example: value["example"], settings: value["settings"] };
  return { broken: "make: it has to give back { example, settings }, both as objects with named values." };
}

async function askOne(box: Box, code: string, name: string, values: Json[], seed: number): Promise<Said> {
  const answer = await box.ask(code, { values, calls: [{ name, takes: values.map((_, i) => i) }], seed });
  if (!answer.ok) return { error: answer.problem };
  const [said]: Said[] = JSON.parse(answer.answer);
  return said ?? { error: "It said nothing." };
}

const isFacts = (value: Json | undefined): value is Facts => typeof value === "object" && value !== null && !Array.isArray(value);
const lengthOf = (list: Json | undefined) => (Array.isArray(list) ? list.length : Infinity);
