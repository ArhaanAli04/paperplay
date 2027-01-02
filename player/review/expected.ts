/**
 * What has to be in the picture at a step, worked out from the record and the plan alone. This is done a second time on
 * purpose, and in another way than in layout/: if both shared their code, a mistake in it would be right twice.
 * Only the smallest rules are shared, such as what a name in braces means.
 */
import { field, fill, type Json, names, show } from "../formats/check.ts";
import type { DrawingPlan, Part, StepRecord } from "../formats/types.ts";
import type { Meaning } from "../layout/shapes.ts";

export interface Wanted {
  id: string;
  part: Part;
  entry: Json;
  /** Its name in the picture, if it has one. */
  text?: string;
  colour: Meaning;
  grown: boolean;
  /** It belongs to a list that the method can change. */
  changes: boolean;
}

/** One approach at one step. */
export interface Moment {
  n: number;
  count: number;
  parts: Map<string, Wanted>;
  /** The one number with its words, and the sentence below it. */
  number: string;
  sentence: string;
}

/** A value as people read it. A long number has two places behind the point. */
export function said(value: Json | undefined): string {
  if (typeof value === "number" && !Number.isInteger(value)) return String(Math.round(value * 100) / 100);
  return show(value) ?? (typeof value === "number" ? String(value) : value === undefined || value === null ? "" : JSON.stringify(value));
}

const filled = (text: string, find: (name: string) => Json | undefined) => text.replaceAll(/\{([^{}]+)\}/g, (_, name: string) => said(find(name)));

export const isLine = ({ type, from }: Part) => type === "line" || (type === "arrow" && from !== undefined);

/** "bed is kept." begins with a word, so it gets a capital letter. "x is 5." begins with a name that has only one. */
function withCapital(sentence: string): string {
  const [first = ""] = sentence.split(/[ ,.]/);
  return first.length > 1 && /^[a-z]+$/.test(first) ? `${first.slice(0, 1).toUpperCase()}${sentence.slice(1)}` : sentence;
}

/** The two plain lines above the pictures. */
export const linesOf = ({ problem, shapes }: DrawingPlan, { example }: StepRecord) => [problem, shapes].map((line) => filled(line, (name) => example[name]));

interface Mark {
  colour: Meaning;
  grown: boolean;
}

/** The last thing that the plan said about a part, and what the part had been for good before that. */
interface Known {
  step: number;
  mark: Mark;
  before: Mark | undefined;
}

/** All steps of one approach. */
export function momentsOf(plan: DrawingPlan, record: StepRecord): Moment[] {
  // It counts for as long as the part has been there without a break
  const marks = new Map<string, Known>();
  let there = new Map<string, Omit<Wanted, keyof Mark>>();
  return record.steps.map((step, i) => {
    there = partsAt(plan, record, i);
    for (const id of marks.keys()) if (!there.has(id)) marks.delete(id);
    for (const { part, path, colour, grow = false } of plan.looks[step.kind] ?? []) {
      const list = path === undefined ? undefined : step.facts[path.slice(1, -1)];
      const ids = Array.isArray(list) ? along(there, list) : alike(there, fill(part ?? "", (name) => step.facts[name]) ?? "");
      for (const id of ids) marks.set(id, { step: i, mark: { colour, grown: grow }, before: forGood(marks.get(id)) });
    }
    const percentages = Object.entries(record.units ?? {}).flatMap(([name, unit]) => (unit === "percent" ? [`{${name}}`] : []));
    const withSigns = percentages.reduce((text, name) => [" %", "%", " percent"].reduce((known, sign) => known.replaceAll(`${name}${sign}`, name), text).replaceAll(name, `${name}%`), plan.say[step.kind] ?? "");
    const { one = "", many = "", percent: of = "" } = plan.number;
    return {
      n: step.n,
      count: step.count,
      parts: new Map([...there].map(([id, known]) => [id, { ...known, ...markAt(marks.get(id), i) }])),
      number: record.units?.count === "percent" ? `${said(step.count)}% ${of}` : `${said(step.count)} ${step.count === 1 ? one : many}`,
      sentence: withCapital(filled(withSigns, (name) => (name === "n" ? step.n : name === "count" ? step.count : step.facts[name]))),
    };
  });
}

/** "active" counts for its own step. After that, the part is what it was before if that was final, and otherwise seen. */
function markAt(known: Known | undefined, i: number): Mark {
  if (!known) return { colour: "waiting", grown: false };
  if (known.step === i || known.mark.colour !== "active") return known.mark;
  return known.before ?? { colour: "seen", grown: false };
}

function forGood(known: Known | undefined): Mark | undefined {
  if (!known || known.mark.colour === "active") return known?.before;
  return known.mark.colour === "result" || known.mark.colour === "rejected" ? known.mark : undefined;
}

/** Every entry of every list, as the record has it at this step. A list that a step leaves out is still the one from before. */
function partsAt(plan: DrawingPlan, record: StepRecord, i: number): Map<string, Omit<Wanted, keyof Mark>> {
  const all = new Map<string, Omit<Wanted, keyof Mark>>();
  for (const part of plan.parts) {
    const [where = "", name = ""] = part.for.split(".");
    const list = where === "example" ? record.example[name] : record.steps.slice(0, i + 1).findLast(({ facts }) => Object.hasOwn(facts, name))?.facts[name];
    for (const entry of Array.isArray(list) ? list : []) {
      const find = (wanted: string) => field(entry, wanted);
      const id = fill(part.id, find);
      if (id !== undefined) all.set(id, { id, part, entry, changes: where === "step", ...(part.label === undefined || isLine(part) ? {} : { text: filled(part.label, find) }) });
    }
  }
  return all;
}

const alike = (there: Map<string, unknown>, wanted: string) => [...there.keys()].filter((id) => (wanted.endsWith("*") ? id.startsWith(wanted.slice(0, -1)) : id === wanted));

/** The parts that a path names, and the lines from each one to the next. An arrow only counts in its own direction. */
function along(there: Map<string, Omit<Wanted, keyof Mark>>, path: Json[]): string[] {
  const all = [...there.values()];
  const solid = all.filter(({ part }) => !isLine(part) && names(part.id).length === 1);
  const stops = path.map((value) => solid.find(({ part, entry }) => show(field(entry, names(part.id)[0] ?? "")) === show(value))?.id);
  const joins = all.filter(({ part, entry }) => {
    if (!isLine(part)) return false;
    const [from, to] = [part.from, part.to].map((end) => fill(end ?? "", (name) => field(entry, name)));
    return stops.some((stop, i) => i > 0 && ((stops[i - 1] === from && stop === to) || (part.type === "line" && stops[i - 1] === to && stop === from)));
  });
  return [...stops.filter((id) => id !== undefined), ...joins.map(({ id }) => id)];
}
