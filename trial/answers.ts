import { COLOURS, LAYOUTS, PARTS, type Reading } from "./requests.ts";
import type { Facts, Json, StepRecord } from "./types.ts";

/** Plain code checks every answer before anything uses it. Each function gives the answer or says what is wrong with it. */
export type Checked<T> = { ok: true; value: T } | { ok: false; problem: string };
const bad = (problem: string) => ({ ok: false as const, problem });

export function findJson(text: string): Checked<Record<string, unknown>> {
  const inside = /```(?:json)?\s*\n([\s\S]*?)```/.exec(text)?.[1] ?? text;
  const [start, end] = [inside.indexOf("{"), inside.lastIndexOf("}")];
  if (start < 0 || end < start) return bad("There is no JSON object in the answer.");
  try {
    return { ok: true, value: JSON.parse(inside.slice(start, end + 1)) as Record<string, unknown> };
  } catch (error) {
    return bad(`The JSON can't be read: ${error instanceof Error ? error.message : "unknown reason"}`);
  }
}

export function findCode(text: string): Checked<string> {
  const blocks = [...text.matchAll(/```(?:js|javascript)?\s*\n([\s\S]*?)```/g)].map((match) => match[1] ?? "");
  const code = blocks.findLast((block) => /\bmethod\b/.test(block)) ?? (/^\s*function method\b/.test(text) ? text : undefined);
  if (!code) return bad("There is no code block with a function called method in the answer.");
  return { ok: true, value: code.trim() };
}

export function readingFrom(text: string): Checked<Reading> {
  const found = findJson(text);
  if (!found.ok) return found;
  const form = found.value;
  for (const name of ["problem", "idea", "stops", "result"]) {
    if (typeof form[name] !== "string" || !form[name]) return bad(`"${name}" has to be a sentence.`);
  }
  for (const name of ["steps", "unclear", "quotes"]) {
    const list = form[name];
    if (!Array.isArray(list) || !list.every((one) => typeof one === "string")) return bad(`"${name}" has to be a list of sentences.`);
  }
  const { problem, idea, steps, stops, result, unclear, quotes } = form as unknown as Reading;
  if (steps.length === 0) return bad(`"steps" is empty.`);
  // Papers are never stored, only short quotes. So whatever the model copies is cut here.
  const brief = quotes.slice(0, 2).map((quote) => quote.split(/\s+/).slice(0, 40).join(" "));
  return { ok: true, value: { problem, idea, steps, stops, result, unclear, quotes: brief } };
}

const letters = (text: string) => text.toLowerCase().replaceAll(/[^a-z]/g, "");

/** How many of the quotes are really in the paper. Scanned papers have spelling mistakes, so only letters are compared. */
export function realQuotes(quotes: string[], paper: string): number {
  const all = letters(paper);
  return quotes.filter((quote) => {
    const wanted = letters(quote);
    // A scan can misread a few letters, so three of four pieces are enough
    const size = Math.max(8, Math.ceil(wanted.length / 4));
    const pieces = Array.from({ length: Math.ceil(wanted.length / size) }, (_, i) => wanted.slice(i * size, (i + 1) * size));
    return wanted.length > 0 && pieces.filter((piece) => all.includes(piece)).length >= Math.ceil(pieces.length * 0.75);
  }).length;
}

export type Plan = Record<string, Json>;

/** Only what the rough pictures of Day 5 need. Day 7 builds the full definition. */
export function planFrom(text: string, kinds: string[], records: StepRecord[]): Checked<Plan> {
  const found = findJson(text);
  if (!found.ok) return found;
  const plan = found.value as {
    parts?: Record<string, unknown>[];
    layout?: { type?: unknown };
    looks?: Record<string, { colour?: unknown; part?: unknown; path?: unknown }[]>;
    say?: Record<string, unknown>;
    number?: { from?: unknown; label?: unknown };
  };
  if (!Array.isArray(plan.parts) || plan.parts.length === 0) return bad(`"parts" has to be a list with at least one part.`);
  const names: string[] = [];
  for (const part of plan.parts) {
    if (typeof part?.id !== "string") return bad("Every part needs an id.");
    if (!PARTS.some((type) => type === part.type)) return bad(`The part "${part.id}" has the type ${JSON.stringify(part.type)}, which doesn't exist.`);
    names.push(part.id);
    const wrong = fieldsOf(part, records);
    if (wrong) return bad(wrong);
  }
  if (!LAYOUTS.some((type) => type === plan.layout?.type)) return bad(`The layout ${JSON.stringify(plan.layout?.type)} doesn't exist.`);
  for (const kind of kinds) {
    const [looks, says] = [plan.looks?.[kind], plan.say?.[kind]];
    if (!Array.isArray(looks)) return bad(`"looks" has no list for "${kind}".`);
    const colour = looks.find((look) => look?.colour !== undefined && !COLOURS.some((one) => one === look.colour))?.colour;
    if (colour !== undefined) return bad(`The colour ${JSON.stringify(colour)} doesn't exist.`);
    if (typeof says !== "string") return bad(`"say" has no sentence for "${kind}".`);
    if (says.split(/\s+/).length > 8) return bad(`The sentence for "${kind}" has more than eight words.`);
    const steps = records.flatMap((record) => record.steps.filter((step) => step.kind === kind));
    const facts = new Set(steps.flatMap((step) => Object.keys(step.facts)));
    for (const { part, path } of looks) {
      const used = typeof path === "string" ? path : part;
      if (typeof used !== "string") return bad(`Every look for "${kind}" needs a "part" or a "path".`);
      const missing = braces(used).find((name) => !facts.has(name));
      if (missing) return bad(`A look for "${kind}" uses {${missing}}, but that step has no such fact.`);
      if (typeof path === "string" && !steps.every((step) => Array.isArray(step.facts[braces(path)[0] ?? ""]))) {
        return bad(`The path ${path} for "${kind}" has to be one fact that is a list.`);
      }
      const start = used.split(/[{*]/)[0] ?? "";
      if (path === undefined && !names.some((name) => name.split("{")[0] === start)) return bad(`The look "${used}" for "${kind}" fits no part.`);
    }
    const unknown = braces(says).find((name) => name !== "count" && !facts.has(name));
    if (unknown) return bad(`The sentence for "${kind}" uses {${unknown}}, but that step has no such fact.`);
  }
  if (plan.number?.from !== "count" || typeof plan.number.label !== "string") return bad(`"number" needs "from": "count" and a label.`);
  return { ok: true, value: found.value as Plan };
}

/** The names in braces in a piece of text. */
export function braces(text: string): string[] {
  return [...text.matchAll(/\{([^}]+)\}/g)].map((match) => match[1] ?? "");
}

/** The list that gives one part for each entry: from the example, or from the facts of one step. */
export function entriesFor(source: unknown, record: StepRecord, step?: StepRecord["steps"][number]): Json[] | null {
  const [where, name, ...rest] = typeof source === "string" ? source.split(".") : [];
  if (!name || rest.length > 0) return null;
  const from = where === "example" ? (record.example as Facts) : where === "step" ? (step ?? record.steps[0])?.facts : undefined;
  const list = from?.[name];
  return Array.isArray(list) ? list : null;
}

/** Both methods share one plan, so every field that a part uses has to be there in both. */
function fieldsOf(part: Record<string, unknown>, records: StepRecord[]): string | null {
  for (const record of records) {
    const entry = entriesFor(part.for, record)?.[0];
    if (entry === undefined) return `The part "${String(part.id)}" needs a list in "for", but ${JSON.stringify(part.for)} isn't one.`;
    const known = Array.isArray(entry) ? Object.keys(entry) : typeof entry === "object" && entry ? Object.keys(entry) : [];
    const { for: _, type: __, ...texts } = part;
    const missing = Object.values(texts)
      .flatMap((text) => (typeof text === "string" ? braces(text) : []))
      .find((name) => !known.includes(name));
    if (missing) return `The part "${String(part.id)}" uses {${missing}}, but the entries of ${String(part.for)} in "${record.approach}" have no such field.`;
  }
  return null;
}
