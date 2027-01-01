/** Does the picture show what the record says? Every part, name, number, sentence, colour and length, at one step. */
import { field, fill, type Json, names } from "../formats/check.ts";
import type { Part } from "../formats/types.ts";
import type { Label, Panel, Picture, Shape, Word } from "../layout/shapes.ts";
import { isLine, type Moment, type Wanted } from "./expected.ts";

/** Says a mistake. "about" is the same for the same mistake at another step, so that it's told only once. */
export type Say = (about: string, mistake: string) => void;

const FORMS = { dot: "dot", box: "box", bar: "bar", grid: "cell", arrow: "pointer", line: "line" } as const;
const formOf = (part: Part): Shape["type"] | undefined => (part.type === "label" ? undefined : isLine(part) ? "line" : FORMS[part.type]);

const twice = (ids: string[]) => ids.filter((id, i) => ids.indexOf(id) !== i);

export function checkParts(wanted: Moment, { n, count, shapes, labels }: Pick<Panel, "n" | "count" | "shapes" | "labels">, say: Say): void {
  if (n !== wanted.n) say("step", `it shows step ${n}`);
  if (count !== wanted.count) say("count", `it counts ${count}, and the record says ${wanted.count}`);
  for (const id of twice(shapes.map((one) => one.id))) say(`twice ${id}`, `"${id}" is there twice`);
  for (const id of twice(labels.map(({ of }) => of))) say(`name twice ${id}`, `"${id}" has two names`);
  const [drawn, named] = [new Map(shapes.map((one) => [one.id, one])), new Map(labels.map((one) => [one.of, one]))];
  for (const one of wanted.parts.values()) checkPart(one, drawn.get(one.id), named.get(one.id), say);
  for (const id of drawn.keys()) if (!wanted.parts.has(id)) say(`more ${id}`, `"${id}" is there, and the record doesn't have it at this step`);
  for (const id of named.keys()) if (!wanted.parts.has(id)) say(`more name ${id}`, `there is a name for "${id}", and the record doesn't have it at this step`);
}

function checkPart({ id, part, entry, text, colour, grown }: Wanted, shape: Shape | undefined, label: Label | undefined, say: Say): void {
  const form = formOf(part);
  if (form !== undefined && !shape) say(`gone ${id}`, `"${id}" is missing`);
  if (shape) {
    if (shape.type !== form) say(`form ${id}`, `"${id}" is a ${shape.type}, and the plan says ${part.type}`);
    if (shape.type === "line" && shape.head !== (part.type === "arrow")) say(`head ${id}`, `"${id}" ${shape.head ? "has a head" : "has no head"}, and the plan says ${part.type}`);
    if (shape.colour !== colour) say(`colour ${id}`, `"${id}" is drawn as "${shape.colour}", and it has to be "${colour}"`);
    for (const [name, value] of Object.entries(shape.values)) if (JSON.stringify(value) !== JSON.stringify(field(entry, name))) say(`value ${id}`, `"${id}" stands for ${JSON.stringify(value)}, and the record says ${JSON.stringify(field(entry, name) ?? null)}`);
    if (shape.grown !== grown) say(`grown ${id}`, `"${id}" ${grown ? "has to be bigger" : "is bigger, and nothing says so"}`);
  }
  if (text !== undefined && !label) say(`no name ${id}`, `the name "${text}" of "${id}" is missing`);
  if (!label) return;
  if (label.text !== text) say(`name ${id}`, text === undefined ? `"${id}" has the name "${label.text}", and the plan gives it none` : `"${id}" says "${label.text}", and the record says "${text}"`);
  if (label.colour !== colour && shape?.colour === colour) say(`name colour ${id}`, `the name of "${id}" is drawn as "${label.colour}", and it has to be "${colour}"`);
  if (!shape && label.colour !== colour) say(`colour ${id}`, `"${id}" is drawn as "${label.colour}", and it has to be "${colour}"`);
}

/** The ids of the parts that a line joins. */
export const endsOf = ({ part, entry }: Wanted) => [part.from, part.to].map((end) => fill(end ?? "", (name): Json | undefined => field(entry, name)) ?? "");

/** One number that the plan names for a part, such as its x. */
export function numberOf({ part, entry }: Wanted, which: "x" | "y" | "size" | "heading"): number | undefined {
  const [name] = names(part[which] ?? "");
  const value = name === undefined ? undefined : field(entry, name);
  return typeof value === "number" ? value : undefined;
}

// ---------------------------------------------------------------- the words around the pictures

/** Takes as many lines of text as the wanted one needs, as long as they stand right below each other. */
function taken(words: Word[], wanted: string): Word[] {
  const own: Word[] = [];
  for (let next = words[0]; next && letters(own).length < wanted.length; next = words[0]) {
    const last = own.at(-1);
    if (last && (Math.abs(next.x - last.x) > 1 || next.y <= last.y || next.y > last.y + 2 * last.size)) break;
    own.push(...words.splice(0, 1));
  }
  return own;
}

/** All lines of one text, as one. */
const letters = (words: Word[]) => words.map(({ text }) => text).join(" ");
/** A text is broken into lines at its spaces, so two of them in a row can't be told from one. */
const plain = (text: string) => text.split(" ").filter((word) => word !== "").join(" ");

/** The two lines, the names, the numbers and the sentences. Each has to be right, and at its own approach. */
export function checkWords(picture: Picture, lines: string[], approaches: { name: string; moment: Moment }[], say: (approach: number | undefined) => Say): void {
  const all = { lines: [...picture.lines], names: [...picture.names], numbers: [...picture.numbers], sentences: [...picture.sentences] };
  for (const [i, line] of lines.entries()) same(taken(all.lines, plain(line)), line, `line ${i}`, "the line above the pictures", say(undefined));
  const headings = approaches.map(({ name }, i) => same(taken(all.names, plain(name)), name, "heading", "its heading", say(i)));
  // On the laptop, each sentence has a heading of its own
  const aside = all.names.length > 0 ? approaches.map(({ name }, i) => same(taken(all.names, plain(name)), name, "second heading", "the heading of its sentence", say(i))) : undefined;
  for (const [i, { name, moment }] of approaches.entries()) {
    const number = same(taken(all.numbers, plain(moment.number)), moment.number, "number", "its number", say(i));
    const sentence = same(taken(all.sentences, plain(moment.sentence)), moment.sentence, "sentence", "its sentence", say(i));
    const panel = picture.panels[i];
    if (!panel) continue;
    // Somebody who can't see the picture hears the same facts
    if (panel.spoken !== `${name}: ${moment.number}. ${moment.sentence}`) say(i)("spoken", `what people hear is "${panel.spoken}", and that isn't what they see`);
    const below = (words: Word[], top: number) => words.every(({ x, y, width }) => y > top && x >= panel.x - 1 && x + width <= panel.x + panel.width + 1);
    const next = Math.min(Infinity, ...picture.panels.filter((other) => other.y > panel.y && Math.abs(other.x - panel.x) < 1).map(({ y }) => y));
    if (!below(number, panel.y + panel.height) || number.some(({ y }) => y > next)) say(i)("number place", "its number isn't below its own picture");
    if (!(headings[i] ?? []).every(({ x, y }) => y <= panel.y && x >= panel.x - 1 && x < panel.x + panel.width)) say(i)("heading place", "its heading isn't above its own picture");
    const [above, after] = aside ? [Math.max(...(aside[i] ?? []).map(({ y }) => y)), Math.min(Infinity, ...(aside[i + 1] ?? []).map(({ y }) => y))] : [panel.y + panel.height, next];
    if (sentence.some(({ y }) => y <= above || y >= after) || (!aside && !below(sentence, above))) say(i)("sentence place", "its sentence isn't at its own approach");
  }
  for (const [what, left] of Object.entries(all)) if (left.length > 0) say(undefined)(`more ${what}`, `there are words that nothing asks for: "${letters(left)}"`);
}

function same(words: Word[], wanted: string, about: string, what: string, say: Say): Word[] {
  if (letters(words) !== plain(wanted)) say(about, `${what} says "${letters(words)}", and it has to be "${wanted}"`);
  return words;
}
