export type Json = null | boolean | number | string | Json[] | { [name: string]: Json };
export type Facts = { [name: string]: Json };

export interface Step {
  n: number;
  kind: string;
  facts: Facts;
  count: number;
}

/** What a method did, one step at a time. The shape is in PLAN.md, part 4. */
export interface StepRecord {
  version: 1;
  approach: string;
  example: Json;
  settings: Json;
  seed?: number;
  units?: Record<string, "percent">;
  steps: Step[];
  result: Json;
}

export interface Example {
  input: Json;
  settings: Json;
  /** The fixed number that all of the method's random numbers start from. */
  seed: number;
}

export interface Approach {
  id: string;
  name: string;
  /** The id of its paper in papers.json. */
  paper: string;
  /** What this approach's facts look like, where it differs from the other one. */
  facts: string;
}

export interface Concept {
  id: string;
  title: string;
  problem: string;
  /** One finished unit of work. Every approach uses the same one, or the comparison misleads. */
  oneStep: string;
  /** What goes in, what comes out, and what each kind of step says. It never explains the method. */
  contract: string;
  kinds: string[];
  countMeans: string;
  approaches: [Approach, Approach];
  /** The example that people see. */
  show: Example;
  /** Random ones. The same number always gives the same examples. */
  examples: (howMany: number) => Example[];
  /** Compares a record with the known answer. Every problem is one plain sentence. */
  check: (approach: string, record: StepRecord, seed: number) => string[];
}
