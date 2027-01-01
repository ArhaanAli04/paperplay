/**
 * Checks the three files of a visual, and the Checker's tests. The shapes are in definitions.json. The rules that a shape can't say are here.
 * agents/paperplay_agents/formats.py does the same in Python, with the same words. If you change one, change the other:
 * the files in tests/formats/ and scripts/compare_checkers.py show whether both still agree.
 */
import definitions from "./definitions.json" with { type: "json" };
import type { DrawingPlan, Part, StepRecord, TestSheet, Visual } from "./types.ts";

export type Json = null | boolean | number | string | Json[] | { [name: string]: Json };
type Named = { [name: string]: Json };

/** Either the file, or everything that's wrong with it. */
export type Checked<T> = { ok: true; value: T } | { ok: false; problems: string[] };

export const readRecord = (text: string) => read<StepRecord>(text, "StepRecord", recordRules);
export const readPlan = (text: string) => read<DrawingPlan>(text, "DrawingPlan", planRules);
export const readVisual = (text: string) => read<Visual>(text, "Visual", visualRules);
export const readSheet = (text: string) => read<TestSheet>(text, "TestSheet", sheetRules);

const MOST_BYTES = 1_000_000;
const MOST_LEVELS = 50;
const MOST_PROBLEMS = 20;
const MOST_KINDS = 6;
const MOST_WORDS = 8;

function read<T>(text: string, definition: keyof typeof definitions.$defs, rules: (value: T, where: string) => string[]): Checked<T> {
  if (new TextEncoder().encode(text).length > MOST_BYTES) return { ok: false, problems: ["The file is larger than 1 MB."] };
  let value: Json;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, problems: ["The file isn't valid JSON."] };
  }
  let problems = basics(value);
  if (problems.length === 0) problems = shape(value, definitions.$defs[definition], "");
  const hasShape = (one: Json): one is Json & T => one !== undefined && problems.length === 0;
  // The rules rely on the shape, so they only run once that is right
  if (!hasShape(value)) return { ok: false, problems: tidy(problems) };
  problems = rules(value, "");
  return problems.length === 0 ? { ok: true, value } : { ok: false, problems: tidy(problems) };
}

/** Every problem once, in a fixed order, and not hundreds of them. */
function tidy(problems: string[]): string[] {
  const all = [...new Set(problems)].toSorted((a, b) => (a < b ? -1 : 1));
  return all.length > MOST_PROBLEMS ? [...all.slice(0, MOST_PROBLEMS), `And ${all.length - MOST_PROBLEMS} more.`] : all;
}

/** What no JSON file here may have, wherever it is. */
function basics(value: Json): string[] {
  let level: Json[] = [value];
  for (let depth = 0; level.length > 0; depth++) {
    if (depth > MOST_LEVELS) return [`The file has lists inside lists more than ${MOST_LEVELS} levels deep.`];
    if (level.some((one) => typeof one === "number" && !Number.isFinite(one))) return ["The file has a number that is too large."];
    level = level.flatMap((one) => (Array.isArray(one) ? one : isNamed(one) ? Object.values(one) : []));
  }
  return [];
}

// ---------------------------------------------------------------- the shape

interface Definition {
  $ref?: string;
  type?: string;
  const?: unknown;
  enum?: string[];
  required?: string[];
  properties?: Record<string, Definition>;
  additionalProperties?: boolean | Definition;
  items?: Definition;
  minItems?: number;
  maxItems?: number;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  pattern?: string;
}

const TYPES: Record<string, [string, (value: Json) => boolean]> = {
  object: ["an object with named values", isNamed],
  array: ["a list", Array.isArray],
  string: ["text", (value) => typeof value === "string"],
  number: ["a number", (value) => typeof value === "number"],
  integer: ["a whole number", (value) => Number.isInteger(value)],
  boolean: ["true or false", (value) => typeof value === "boolean"],
};

function shape(value: Json, wanted: Definition, where: string): string[] {
  const here = where || "The file";
  if (wanted.$ref) return shape(value, (definitions.$defs as Record<string, Definition>)[wanted.$ref.replace("#/$defs/", "")] ?? {}, where);
  if ("const" in wanted) return value === wanted.const ? [] : [`${here} has to be ${JSON.stringify(wanted.const)}.`];
  if (wanted.enum) {
    if (typeof value === "string" && wanted.enum.includes(value)) return [];
    return [`${here} has to be one of ${wanted.enum.join(", ")}${typeof value === "string" ? `, but it's ${quote(value)}` : ""}.`];
  }
  const [name, isType] = TYPES[wanted.type ?? ""] ?? ["", () => true];
  if (!isType(value)) return [`${here} has to be ${name}.`];
  if (typeof value === "string") return textShape(value, wanted, here);
  if (typeof value === "number") {
    if (wanted.minimum !== undefined && value < wanted.minimum) return [`${here} has to be ${wanted.minimum} or more.`];
    if (wanted.maximum !== undefined && value > wanted.maximum) return [`${here} has to be ${wanted.maximum} or less.`];
    return [];
  }
  if (Array.isArray(value)) {
    if (value.length < (wanted.minItems ?? 0)) return [`${here} has ${value.length} entries, and it needs at least ${wanted.minItems}.`];
    if (value.length > (wanted.maxItems ?? Infinity)) return [`${here} has ${value.length} entries, and at most ${wanted.maxItems} are allowed.`];
    const { items } = wanted;
    return items ? value.flatMap((one, i) => shape(one, items, `${where}[${i}]`)) : [];
  }
  return isNamed(value) ? namedShape(value, wanted, where) : [];
}

function textShape(value: string, wanted: Definition, here: string): string[] {
  const long = Array.from(value).length;
  if (long < (wanted.minLength ?? 0)) return [`${here} is empty.`];
  if (long > (wanted.maxLength ?? Infinity)) return [`${here} has ${long} characters, and at most ${wanted.maxLength} are allowed.`];
  if (wanted.pattern && !new RegExp(wanted.pattern).test(value)) return [`${here} can't be ${quote(value)}, because it has another form.`];
  return [];
}

function namedShape(value: Named, wanted: Definition, where: string): string[] {
  const problems = (wanted.required ?? []).filter((name) => !has(value, name)).map((name) => `${where || "The file"} needs ${quote(name)}.`);
  for (const [name, inner] of Object.entries(value)) {
    const known = wanted.properties && has(wanted.properties, name) ? wanted.properties[name] : undefined;
    const others = wanted.additionalProperties;
    if (known) problems.push(...shape(inner, known, at(where, name)));
    else if (others === false) problems.push(`${where || "The file"} has ${quote(name)}, which isn't allowed there.`);
    else if (typeof others === "object") problems.push(...shape(inner, others, at(where, name)));
  }
  return problems;
}

// ---------------------------------------------------------------- the rules for a step record

function recordRules(record: StepRecord, where: string): string[] {
  const problems: string[] = [];
  const steps = at(where, "steps");
  const wrong = record.steps.findIndex((step, i) => step.n !== i + 1);
  if (wrong >= 0) problems.push(`${steps}[${wrong}].n has to be ${wrong + 1}, because the steps count up by one.`);

  const first = new Map<string, string>();
  for (const [i, { kind, facts }] of record.steps.entries()) {
    const now = Object.keys(facts).toSorted().join(", ");
    const known = first.get(kind);
    if (known === undefined) first.set(kind, now);
    else if (known !== now) {
      problems.push(`${steps}[${i}].facts has to have the same names as the first "${kind}" step: ${known || "none"}.`);
      break;
    }
  }
  if (first.size > MOST_KINDS) problems.push(`${steps} has ${first.size} kinds of step, and at most ${MOST_KINDS} are allowed.`);

  for (const name of Object.keys(record.units ?? {})) {
    const values = record.steps.flatMap((step) => (name === "count" ? [step.count] : has(step.facts, name) ? [step.facts[name] ?? null] : []));
    if (values.length === 0) problems.push(`${at(where, "units")} has ${quote(name)}, but no step has such a fact.`);
    else if (!values.every((value) => typeof value === "number" && value >= 0 && value <= 100)) {
      problems.push(`${at(where, "units")} says that ${quote(name)} is a percentage, so it has to be a number from 0 to 100 in every step.`);
    }
  }
  return problems;
}

// ---------------------------------------------------------------- the rules for a drawing plan

function planRules(plan: DrawingPlan, where: string): string[] {
  const problems: string[] = [];
  const text = (value: string | undefined, name: string) => {
    if (value !== undefined && /[{}]/.test(value.replaceAll(/\{[^{}]+\}/g, ""))) problems.push(`${at(where, name)} has a brace without its partner.`);
  };
  text(plan.problem, "problem");
  text(plan.shapes, "shapes");

  const ids = new Set<string>();
  for (const [i, part] of plan.parts.entries()) {
    const here = `${at(where, "parts")}[${i}]`;
    for (const name of ["id", "label", "x", "y", "size", "from", "to", "inside", "heading"] as const) text(part[name], `parts[${i}].${name}`);
    if (ids.has(part.id)) problems.push(`${here}.id is ${quote(part.id)}, and an earlier part has that too.`);
    ids.add(part.id);
    problems.push(...partRules(part, plan.layout.type, here));
  }

  const kinds = new Set([...Object.keys(plan.looks), ...Object.keys(plan.say)]);
  if (kinds.size > MOST_KINDS) problems.push(`${where || "The file"} has ${kinds.size} kinds of step, and at most ${MOST_KINDS} are allowed.`);
  for (const kind of kinds) {
    if (!has(plan.looks, kind)) problems.push(`${at(where, "looks")} needs ${quote(kind)}, because "say" has it.`);
    if (!has(plan.say, kind)) problems.push(`${at(where, "say")} needs ${quote(kind)}, because "looks" has it.`);
    for (const [i, look] of (has(plan.looks, kind) ? (plan.looks[kind] ?? []) : []).entries()) {
      text(look.part, `looks.${kind}[${i}].part`);
      const here = `${at(where, "looks")}.${kind}[${i}]`;
      if ((look.part === undefined) === (look.path === undefined)) problems.push(`${here} needs either "part" or "path".`);
      if (look.part?.slice(0, -1).includes("*")) problems.push(`${here}.part can have a * only at its end.`);
    }
    const sentence = has(plan.say, kind) ? plan.say[kind] : undefined;
    text(sentence, `say.${kind}`);
    const long = (sentence ?? "").split(" ").filter((word) => word !== "").length;
    if (long > MOST_WORDS) problems.push(`${at(where, "say")}.${kind} has ${long} words, and at most ${MOST_WORDS} are allowed.`);
  }

  const { one, many, percent } = plan.number;
  const amount = one !== undefined && many !== undefined;
  const mixed = percent !== undefined && (one !== undefined || many !== undefined);
  if (mixed || (!amount && percent === undefined)) problems.push(`${at(where, "number")} needs either "one" and "many", or "percent".`);
  return problems;
}

const ONE_NAME = /^\{[^{}]+\}$/;

function partRules(part: Part, layout: DrawingPlan["layout"]["type"], here: string): string[] {
  const problems: string[] = [];
  const needs = (...wanted: (keyof Part)[]) => {
    for (const name of wanted) if (part[name] === undefined) problems.push(`${here} needs "${name}", because it's ${part.type === "arrow" ? "an" : "a"} ${part.type}.`);
  };
  const joins = part.type === "line" || (part.type === "arrow" && (part.from !== undefined || part.to !== undefined));
  if (joins) needs("from", "to");
  if (part.type === "arrow" && !joins) needs("heading");
  if (part.type === "bar") needs("size");
  if (part.type === "label") needs("label");
  if (!joins && (part.from !== undefined || part.to !== undefined)) problems.push(`${here} has "from" or "to", which only a line or an arrow can have.`);
  if (part.heading !== undefined && (part.type !== "arrow" || joins)) problems.push(`${here} has "heading", which only an arrow without "from" and "to" can have.`);
  if (part.heading === "movement" && !part.for.startsWith("step.")) problems.push(`${here} can't point the way it moves, because ${quote(part.for)} never changes.`);
  if (layout === "free" && !joins && part.inside === undefined && (part.x === undefined || part.y === undefined)) {
    problems.push(`${here} needs "x" and "y", because the layout is "free".`);
  }
  if (layout === "grid" && (part.x === undefined) !== (part.y === undefined)) problems.push(`${here} needs both "x" and "y", its column and its row, or neither.`);
  if (layout !== "free" && layout !== "grid" && (part.x !== undefined || part.y !== undefined)) problems.push(`${here} has "x" or "y", which only the layouts "free" and "grid" use.`);
  for (const name of ["x", "y", "size", "heading"] as const) {
    const value = part[name];
    if (value !== undefined && value !== "movement" && !ONE_NAME.test(value)) problems.push(`${here}.${name} has to be one name in braces.`);
  }
  return problems;
}

// ---------------------------------------------------------------- does the plan fit the records?

/** The plan and the records can each be right and still not belong together. Both have to be checked by themselves first. */
export function fits(plan: DrawingPlan, records: StepRecord[]): string[] {
  const problems: string[] = [];
  const [one] = records;
  if (!one) return ["There is no step record."];
  for (const record of records) {
    if (!same(record.example, one.example)) problems.push(`"${record.approach}" ran on another example than "${one.approach}".`);
    if (!same(record.settings, one.settings)) problems.push(`"${record.approach}" ran with other settings than "${one.approach}".`);
    problems.push(...fitsOne(plan, record).map((problem) => `"${record.approach}": ${problem}`));
  }
  const known = new Set(records.flatMap((record) => record.steps.map((step) => step.kind)));
  for (const kind of Object.keys(plan.looks)) if (!known.has(kind)) problems.push(`The plan has ${quote(kind)}, but no approach has such a step.`);
  return tidy(problems);
}

/** What was found. The same mistake often shows up at many steps, and then the first one is enough. */
class Found {
  readonly #all = new Map<string, string>();

  add(problem: string, mistake = problem): void {
    if (!this.#all.has(mistake)) this.#all.set(mistake, problem);
  }

  list(): string[] {
    return [...this.#all.values()];
  }
}

interface Thing {
  id: string;
  part: Part;
  entry: Json;
}

function fitsOne(plan: DrawingPlan, record: StepRecord): string[] {
  const problems = new Found();
  for (const [name, line] of [["problem", plan.problem], ["shapes", plan.shapes]] as const) {
    for (const wanted of names(line)) {
      const value = has(record.example, wanted) ? record.example[wanted] : undefined;
      if (show(value) === undefined) problems.add(`"${name}" uses {${wanted}}, but the example has no word or whole number with that name.`);
    }
  }
  const percent = has(record.units ?? {}, "count");
  if (percent && plan.number.percent === undefined) problems.add(`the count is a percentage, so "number" needs "percent".`);
  if (!percent && plan.number.percent !== undefined) problems.add(`the count isn't a percentage, so "number" needs "one" and "many".`);

  for (const part of plan.parts) {
    const [from = "", list = ""] = part.for.split(".");
    const source = from === "example" ? record.example : (record.steps[0]?.facts ?? {});
    if (!has(source, list) || !Array.isArray(source[list])) {
      problems.add(`the part ${quote(part.id)} needs a list, but ${quote(part.for)} isn't one${from === "step" ? " in the first step" : ""}.`);
    }
  }
  if (problems.list().length > 0) return problems.list();

  // A list that a step doesn't repeat stays as it was
  const lists = new Map<string, Json[]>();
  let things: Thing[] = [];
  for (const [i, step] of record.steps.entries()) {
    let changed = i === 0;
    for (const { for: from } of plan.parts) {
      const list = from.slice(from.indexOf(".") + 1);
      const source = from.startsWith("example.") ? (i === 0 ? record.example : {}) : step.facts;
      if (!has(source, list)) continue;
      const value = source[list];
      if (Array.isArray(value)) lists.set(from, value);
      else problems.add(`${quote(from)} has to be a list in every "${step.kind}" step.`);
      changed = true;
    }
    if (changed) {
      things = thingsIn(plan, lists, problems);
      joined(things, problems);
    }
    stepFits(plan, step, things, problems);
  }
  return problems.list();
}

/** One thing for each entry of each part's list. Says what an entry lacks. */
function thingsIn(plan: DrawingPlan, lists: Map<string, Json[]>, problems: Found): Thing[] {
  const seen = new Set<string>();
  return plan.parts.flatMap((part) =>
    (lists.get(part.for) ?? []).flatMap((entry): Thing[] => {
      const named = `the part ${quote(part.id)}`;
      for (const name of ["id", "label", "x", "y", "size", "from", "to", "inside", "heading"] as const) {
        for (const wanted of names(part[name] ?? "")) {
          const value = field(entry, wanted);
          if (value === undefined) problems.add(`${named} uses {${wanted}}, but not every entry of ${quote(part.for)} has it.`);
          else if (["x", "y", "size", "heading"].includes(name) ? typeof value !== "number" : name !== "label" && show(value) === undefined) {
            const kind = ["x", "y", "size", "heading"].includes(name) ? "a number" : "a word or a whole number";
            problems.add(`${named} uses {${wanted}} for "${name}", so it has to be ${kind}.`);
          }
        }
      }
      const id = fill(part.id, (name) => field(entry, name));
      if (id === undefined) return [];
      if (seen.has(id)) problems.add(`the part ${quote(part.id)} gives the id ${quote(id)} twice.`, `${named} twice`);
      seen.add(id);
      return [{ id, part, entry }];
    }),
  );
}

/** The parts that a line joins, and the box that holds a part, have to be there. */
function joined(things: Thing[], problems: Found): void {
  const boxes = new Set(things.filter(({ part }) => part.type === "box").map(({ id }) => id));
  const solid = new Set(things.filter(({ part }) => part.type !== "line").map(({ id }) => id));
  for (const { part, entry } of things) {
    for (const name of ["from", "to", "inside"] as const) {
      const text = part[name];
      const id = text === undefined ? undefined : fill(text, (wanted) => field(entry, wanted));
      if (id === undefined || (name === "inside" ? boxes : solid).has(id)) continue;
      problems.add(`the part ${quote(part.id)} has "${name}": ${quote(id)}, but there is no such ${name === "inside" ? "box" : "part"}.`, `${part.id} ${name}`);
    }
  }
}

function stepFits(plan: DrawingPlan, step: StepRecord["steps"][number], things: Thing[], problems: Found): void {
  const kind = `"${step.kind}"`;
  if (!has(plan.looks, step.kind)) {
    problems.add(`the plan has no looks and no sentence for ${kind}.`);
    return;
  }
  const fact = (name: string) => (has(step.facts, name) ? step.facts[name] : undefined);
  for (const wanted of names(plan.say[step.kind] ?? "")) {
    if (wanted !== "n" && wanted !== "count" && fact(wanted) === undefined) problems.add(`the sentence for ${kind} uses {${wanted}}, but that step has no such fact.`);
  }
  for (const { part, path } of plan.looks[step.kind] ?? []) {
    if (path !== undefined) {
      const list = fact(path.slice(1, -1));
      const known = new Set(things.flatMap((one) => (one.part.type === "line" || names(one.part.id).length !== 1 ? [] : [show(field(one.entry, names(one.part.id)[0] ?? ""))])));
      if (!Array.isArray(list)) problems.add(`the path ${path} for ${kind} has to be a fact that is a list.`);
      else if (!list.every((value) => show(value) !== undefined && known.has(show(value)))) problems.add(`the path ${path} for ${kind} names something that has no part.`);
      continue;
    }
    const missing = names(part ?? "").find((name) => show(fact(name)) === undefined);
    if (missing !== undefined) {
      problems.add(`a look for ${kind} uses {${missing}}, but that step has no word or whole number with that name.`);
      continue;
    }
    const wanted = fill(part ?? "", fact) ?? "";
    const found = wanted.endsWith("*") ? things.some(({ id }) => id.startsWith(wanted.slice(0, -1))) : things.some(({ id }) => id === wanted);
    if (!found) problems.add(`a look for ${kind} is about ${quote(wanted)}, but there is no such part.`, `${kind} ${part}`);
  }
}

// ---------------------------------------------------------------- the rules for a finished visual

function visualRules(visual: Visual, where: string): string[] {
  const problems: string[] = [];
  const { mode, approaches, papers, plan, limits, movable } = visual;
  if (mode === "compare" && approaches.length < 2) problems.push(`${at(where, "approaches")} needs at least two, because the mode is "compare".`);
  if (mode === "explain" && approaches.length > 1) problems.push(`${at(where, "approaches")} can have only one, because the mode is "explain".`);
  for (const [name, list] of [["papers", papers], ["approaches", approaches]] as const) {
    const ids = list.map(({ id }) => id);
    for (const id of ids.filter((one, i) => ids.indexOf(one) !== i)) problems.push(`${at(where, name)} has ${quote(id)} twice.`);
  }
  for (const [i, { id, paper, record }] of approaches.entries()) {
    const here = `${at(where, "approaches")}[${i}]`;
    if (!papers.some((one) => one.id === paper)) problems.push(`${here}.paper is ${quote(paper)}, but "papers" doesn't have it.`);
    if (record.approach !== id) problems.push(`${here}.record is about ${quote(record.approach)}, but the approach is ${quote(id)}.`);
    problems.push(...recordRules(record, `${here}.record`));
  }
  problems.push(...planRules(plan, at(where, "plan")));
  if (problems.length > 0) return problems;

  const records = approaches.map(({ record }) => record);
  problems.push(...fits(plan, records));
  for (const [i, { list, least, most }] of limits.entries()) {
    const here = `${at(where, "limits")}[${i}]`;
    const example = records[0]?.example ?? {};
    const value = has(example, list) ? example[list] : undefined;
    if (least > most) problems.push(`${here}.least has to be smaller than "most".`);
    else if (!Array.isArray(value)) problems.push(`${here}.list is ${quote(list)}, but the example has no such list.`);
    else if (value.length < least || value.length > most) problems.push(`${here} doesn't allow the example itself, which has ${value.length} entries in ${quote(list)}.`);
  }
  for (const [i, { setting, values, wins }] of movable.entries()) {
    const here = `${at(where, "movable")}[${i}]`;
    const settings = records[0]?.settings ?? {};
    const now = has(settings, setting) ? settings[setting] : undefined;
    if (now === undefined) problems.push(`${here}.setting is ${quote(setting)}, but the records have no such setting.`);
    else if (!values.some((value) => value === now)) problems.push(`${here}.values has to contain the value that the records ran with.`);
    if (values.some((value, n) => n > 0 && value <= (values[n - 1] ?? 0))) problems.push(`${here}.values has to go up.`);
    if (wins.length !== values.length) problems.push(`${here}.wins needs one entry for each value.`);
    for (const winner of wins) if (winner !== "" && !approaches.some(({ id }) => id === winner)) problems.push(`${here}.wins has ${quote(winner)}, but no approach has that id.`);
    if (new Set(wins.filter((winner) => winner !== "")).size < 2) problems.push(`${here} has the same winner at every value, so it doesn't belong here.`);
  }
  return problems;
}

// ---------------------------------------------------------------- the rules for the Checker's tests

function sheetRules(sheet: TestSheet, where: string): string[] {
  const problems: string[] = [];
  const twice = (list: string, values: string[]) => {
    for (const value of values.filter((one, i) => values.indexOf(one) !== i)) problems.push(`${at(where, list)} needs ${quote(value)} for two things at once.`);
  };
  // The maker gets one size for each, by its name
  twice("limits", sheet.limits.map(({ list }) => list));
  twice("settings", sheet.settings.map(({ setting }) => setting));
  // "make" is always there
  twice("code", ["make", ...sheet.rules.map(({ test }) => test), ...(sheet.slow ? [sheet.slow.test] : [])]);
  for (const { setting } of sheet.settings) if (sheet.limits.some(({ list }) => list === setting)) problems.push(`${at(where, "settings")} has ${quote(setting)}, and a list has that name too.`);
  for (const [name, all] of [["limits", sheet.limits], ["settings", sheet.settings]] as const) {
    for (const [i, { least, most }] of all.entries()) if (least > most) problems.push(`${at(where, name)}[${i}].least can't be larger than "most".`);
  }
  for (const [i, { least, most, whole }] of sheet.settings.entries()) {
    if (whole && !(Number.isInteger(least) && Number.isInteger(most))) problems.push(`${at(where, "settings")}[${i}] is only for whole numbers, so "least" and "most" have to be whole too.`);
  }
  for (const [i, { result }] of sheet.worked.entries()) if (Object.keys(result).length === 0) problems.push(`${at(where, "worked")}[${i}].result is empty, so it shows nothing.`);
  const { upTo = [] } = sheet.slow ?? {};
  twice("slow.upTo", upTo.map(({ list }) => list));
  for (const [i, { list, most }] of upTo.entries()) {
    const limit = sheet.limits.find((one) => one.list === list);
    if (!limit) problems.push(`${at(where, "slow")}.upTo[${i}].list is ${quote(list)}, but "limits" doesn't have it.`);
    else if (most < limit.least) problems.push(`${at(where, "slow")}.upTo[${i}] allows no example at all, because ${quote(list)} has at least ${limit.least} entries.`);
  }
  return problems;
}

// ---------------------------------------------------------------- small helpers

function isNamed(value: Json): value is Named {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const has = (value: object, name: string) => Object.hasOwn(value, name);
const at = (where: string, name: string) => (where ? `${where}.${name}` : name);

/** A name or a value inside a message, never longer than a line. */
function quote(value: string): string {
  const letters = Array.from(value);
  return `"${letters.length > 40 ? `${letters.slice(0, 40).join("")}...` : value}"`;
}

/** The names in braces. */
export function names(text: string): string[] {
  return [...text.matchAll(/\{([^{}]+)\}/g)].map((match) => match[1] ?? "");
}

/** One value of an entry: by its name, by its place in a list, or the entry itself as {value}. */
export function field(entry: Json, name: string): Json | undefined {
  if (Array.isArray(entry)) return /^[0-9]{1,6}$/.test(name) ? entry[Number(name)] : undefined;
  if (isNamed(entry)) return has(entry, name) ? entry[name] : undefined;
  return name === "value" ? entry : undefined;
}

/** A word or a whole number as text. Anything else can't be part of an id. */
export function show(value: Json | undefined): string | undefined {
  if (typeof value === "string") return value;
  return typeof value === "number" && Number.isSafeInteger(value) ? String(value) : undefined;
}

/** Puts the values in place of the names. Undefined if one is missing. */
export function fill(text: string, find: (name: string) => Json | undefined): string | undefined {
  if (names(text).some((name) => show(find(name)) === undefined)) return undefined;
  return text.replaceAll(/\{([^{}]+)\}/g, (_, name: string) => show(find(name)) ?? "");
}

function same(a: Json, b: Json): boolean {
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((one, i) => same(one, b[i] ?? null));
  if (!isNamed(a)) return a === b;
  if (!isNamed(b)) return false;
  const all = Object.keys(a);
  return all.length === Object.keys(b).length && all.every((name) => has(b, name) && same(a[name] ?? null, b[name] ?? null));
}
