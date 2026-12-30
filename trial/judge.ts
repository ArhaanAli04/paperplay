import { runMethod } from "./sandbox.ts";
import type { Concept, Example, StepRecord } from "./types.ts";

export interface Verdict {
  right: boolean;
  /** For the next try: at most three problems, each with the smallest example that shows it. */
  problems: string[];
  failed: number;
  tried: number;
  /** The record for the example that people see, once everything is right. */
  record?: StepRecord;
}

export const HOW_MANY = { route: 300, "next-word": 300, birds: 24 } as Record<string, number>;

/** Runs a method in the sandbox on the example that people see and on random ones, and compares with the known answers. */
export async function judge(concept: Concept, approach: string, code: string, howMany = HOW_MANY[concept.id] ?? 100): Promise<Verdict> {
  const examples = [concept.show, ...concept.examples(howMany)];
  const outcomes = await runMethod(approach, code, examples);
  const bad: { example: Example; size: number; problems: string[] }[] = [];
  let record: StepRecord | undefined;
  for (const [i, outcome] of outcomes.entries()) {
    const example = examples[i];
    if (!example) continue;
    const problems = outcome.ok ? concept.check(approach, outcome.record, example.seed) : [outcome.error];
    if (problems.length > 0) bad.push({ example, size: JSON.stringify(example.input).length, problems });
    else if (i === 0 && outcome.ok) record = outcome.record;
  }
  bad.sort((a, b) => a.size - b.size);
  const said = new Set<string>();
  const problems: string[] = [];
  for (const { example, size, problems: found } of bad) {
    const first = found[0] ?? "";
    // The same mistake with other numbers is said only once
    const pattern = first.replace(/[\d."[\]]+|\b[A-Z]\b/g, "");
    if (said.has(pattern)) continue;
    said.add(pattern);
    const seen = size < 1500 ? ` It happened with the example ${JSON.stringify(example.input)} and the settings ${JSON.stringify(example.settings)}.` : "";
    problems.push(`${found.slice(0, 2).join(" ")}${seen}`);
    if (problems.length === 3) break;
  }
  return { right: bad.length === 0, problems, failed: bad.length, tried: examples.length, ...(record ? { record } : {}) };
}
