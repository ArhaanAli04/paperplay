import type { Facts, Json, StepRecord } from "../types.ts";

export const CLOSE = 1e-6;
export const near = (a: number, b: number, by = CLOSE) => Math.abs(a - b) <= by * Math.max(1, Math.abs(a), Math.abs(b));
export const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
export const isPair = (value: unknown): value is [number, number] =>
  Array.isArray(value) && value.length === 2 && value.every(isNumber);
export const show = (value: unknown) => (isNumber(value) ? String(Number(value.toFixed(4))) : JSON.stringify(value));
export const isFacts = (value: Json | undefined): value is Facts =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Every record ends with one "finish" step that says the same as the result, and has only known kinds before it. */
export function checkFrame(record: StepRecord, kind: string): string[] {
  const problems: string[] = [];
  const last = record.steps.at(-1);
  if (last?.kind !== "finish") problems.push(`The last step has to be of the kind "finish".`);
  const wrong = record.steps.slice(0, -1).find((step) => step.kind !== kind);
  if (wrong) problems.push(`Step ${wrong.n} is of the kind "${wrong.kind}". Before the finish, only "${kind}" is allowed.`);
  if (!isFacts(record.result)) problems.push("The method has to return an object with its result.");
  else if (last && JSON.stringify(sorted(last.facts)) !== JSON.stringify(sorted(record.result))) {
    problems.push("The facts of the last step have to be the same as the returned result.");
  }
  return problems;
}

function sorted(value: Json): Json {
  if (Array.isArray(value)) return value.map(sorted);
  if (!isFacts(value)) return value;
  return Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)]));
}
