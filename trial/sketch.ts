import { braces, entriesFor } from "./answers.ts";
import type { Part } from "../player/formats/types.ts";
import type { Concept, Facts, Json, Step, StepRecord } from "./types.ts";

/**
 * Rough pictures for the trial: draws a step record the way the model's own drawing plan says, and adds nothing to it.
 * If a picture is unclear, the plan is unclear. The real player is built in Phase 3 and shares no code with this.
 */
export interface DrawingPlan {
  parts: ({ id: string; type: string; for: string; [text: string]: unknown } | Part)[];
  layout: { type: string };
  looks: Record<string, { part?: string; path?: string; colour?: string }[]>;
  say: Record<string, string>;
  /** A label in the trial's plans. Since Day 7, a word for one and for many, or what it's a percentage of. */
  number: { label?: string; one?: string; many?: string; percent?: string };
}

interface Thing {
  id: string;
  type: string;
  template: string;
  entry: Facts;
  text: Record<string, string>;
}

const FILL: Record<string, string> = { waiting: "#c3ccca", active: "#b4500a", seen: "#f29a3b", result: "#1546d8", rejected: "#e7ebea" };
const INK = "#15201f";
const SOFT = "#53615f";
const WIDE = 500;
const FONT = `font-family="Helvetica"`;

/** One sheet for a phone: the two methods beside each other, at the start, in the middle and at the end. */
export function sheet(concept: Pick<Concept, "title"> & { approaches: { name: string }[] }, plan: DrawingPlan, records: StepRecord[], caption: string): string {
  const longest = Math.max(...records.map((record) => record.steps.length));
  const middle = Math.max(2, Math.round(longest / 2));
  const moments = [
    { name: "Start", at: 1 },
    { name: "Middle", at: middle },
    { name: "End", at: longest },
  ];
  const body: string[] = [];
  body.push(words(concept.title, 28, 70, 46, INK, "bold"));
  const lines = caption.split("\n").flatMap((line) => wrap(line, 66));
  for (const [i, line] of lines.entries()) body.push(words(line, 28, 116 + i * 40, 30, SOFT));
  let y = 160 + lines.length * 40;
  for (const [i, approach] of concept.approaches.entries()) body.push(words(approach.name, left(i), y - 20, 38, INK, "bold"));
  for (const { name, at } of moments) {
    const frames = records.map((record) => frame(plan, record, Math.min(at, record.steps.length), records));
    const high = Math.max(...frames.map((one) => one.high));
    body.push(words(name, 28, y + 40, 30, SOFT, "bold"));
    for (const [i, one] of frames.entries()) {
      body.push(`<g transform="translate(${left(i)} ${y + 58})"><rect width="${WIDE}" height="${high}" rx="14" fill="#f4f6f5"/>${one.svg}</g>`);
      // A long line gets smaller letters, so that it stays under its own picture
      const size = Math.min(36, Math.floor(WIDE / (one.number.length * 0.56)));
      body.push(words(one.number, left(i), y + 58 + high + 46, size, "#a85200", "bold"));
      wrap(one.says, 31).forEach((line, row) => body.push(words(line, left(i), y + 58 + high + 86 + row * 36, 30, INK)));
    }
    y += 58 + high + 86 + 60;
  }
  const size = `width="1080" height="${y}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" ${size} viewBox="0 0 1080 ${y}"><rect ${size} fill="#ffffff"/>${body.join("\n")}</svg>\n`;
}

const left = (column: number) => 28 + column * (WIDE + 24);

/** The colours after the first n steps, by the id of each part. */
export function coloursAt(plan: DrawingPlan, record: StepRecord, n: number): Map<string, string> {
  const colours = new Map<string, string>();
  for (const step of record.steps.slice(0, n)) {
    for (const [id, colour] of colours) if (colour === "active") colours.set(id, "seen");
    const all = things(plan, record, step);
    for (const { part, path, colour } of plan.looks[step.kind] ?? []) {
      if (!colour) continue;
      if (path) for (const id of alongPath(all, step.facts[braces(path)[0] ?? ""])) colours.set(id, colour);
      if (!part) continue;
      const wanted = fill(part, step.facts);
      const start = wanted.split("*")[0] ?? "";
      for (const { id } of all) if (wanted.includes("*") ? id.startsWith(start) : id === wanted) colours.set(id, colour);
    }
  }
  return colours;
}

/** The parts that a list of entries names, and the lines that join one to the next. */
function alongPath(all: Thing[], list: Json | undefined): string[] {
  if (!Array.isArray(list)) return [];
  const stops = list.map((value) => all.find((one) => one.type !== "line" && one.id === one.template.replaceAll(/\{[^}]+\}/g, show(value)))?.id);
  const joins = all.filter(({ type, text }) => {
    const at = stops.indexOf(text.from);
    return type === "line" && at >= 0 && (stops[at + 1] === text.to || (at > 0 && stops[at - 1] === text.to));
  });
  return [...stops.filter((id) => id !== undefined), ...joins.map((one) => one.id)];
}

function things(plan: DrawingPlan, record: StepRecord, step: Step): Thing[] {
  // A step that doesn't repeat the list, such as the last one, keeps the picture of the step before
  const at = record.steps.indexOf(step);
  return plan.parts.flatMap((part) => {
    const from = record.steps.slice(0, at + 1).findLast((one) => entriesFor(part.for, record, one));
    return (entriesFor(part.for, record, from) ?? []).map((value): Thing => {
      const entry: Facts = Array.isArray(value) ? Object.fromEntries(value.entries()) : (value as Facts);
      const texts = Object.entries(part).flatMap(([name, text]) => (typeof text === "string" ? [[name, fill(text, entry)] as const] : []));
      return { id: fill(part.id, entry), type: part.type, template: part.id, entry, text: Object.fromEntries(texts) };
    });
  });
}

function frame(plan: DrawingPlan, record: StepRecord, n: number, both: StepRecord[]): { svg: string; high: number; number: string; says: string } {
  const step = record.steps[n - 1];
  if (!step) throw new Error(`${record.approach} has no step ${n}`);
  const colours = coloursAt(plan, record, n);
  const all = things(plan, record, step);
  const colour = (id: string) => colours.get(id) ?? "waiting";
  const bars = all.filter((one) => one.type === "bar");
  const drawn = bars.length > 0 ? drawBars(bars, colour) : drawPlaces(plan, record, n, both, all, colour);
  const { label, one, many, percent } = plan.number;
  const number = percent ? `${step.count}% ${percent}` : `${step.count} ${label ?? (step.count === 1 ? one : many)}`;
  const facts = Object.entries({ n: step.n, count: step.count, ...step.facts });
  const shown = Object.fromEntries(facts.map(([name, value]) => [name, record.units?.[name] === "percent" ? `${show(value)}%` : value]));
  return { ...drawn, number, says: fill(plan.say[step.kind] ?? "", shown) };
}

/** Bars lie on their side, one below the other, because their names don't fit under them on a phone. */
function drawBars(bars: Thing[], colour: (id: string) => string) {
  const most = Math.max(...bars.map((one) => Number(one.text.size)));
  const svg = bars.map((one, i) => {
    const long = Math.max(4, (Number(one.text.size) / most) * 230);
    const y = 16 + i * 46;
    const faint = colour(one.id) === "rejected";
    return `${words(one.text.label ?? "", 14, y + 30, 27, faint ? "#8b9896" : INK)}<rect x="256" y="${y + 2}" width="${long}" height="36" rx="6" fill="${FILL[colour(one.id)]}"/>`;
  });
  return { svg: svg.join(""), high: 24 + bars.length * 46 };
}

function drawPlaces(plan: DrawingPlan, record: StepRecord, n: number, both: StepRecord[], all: Thing[], colour: (id: string) => string) {
  const where = positions(plan, both, all);
  const lines = all.filter((one) => one.type === "line" || (one.type === "arrow" && one.text.from));
  const order = ["waiting", "rejected", "seen", "active", "result"];
  const svg = lines
    .toSorted((a, b) => order.indexOf(colour(a.id)) - order.indexOf(colour(b.id)))
    .map((one) => {
      const [from, to] = [where.get(one.text.from ?? ""), where.get(one.text.to ?? "")];
      if (!from || !to) return "";
      const thick = colour(one.id) === "waiting" ? 6 : 12;
      return `<path d="M${from.join(" ")} L${to.join(" ")}" stroke="${FILL[colour(one.id)]}" stroke-width="${thick}" stroke-linecap="round" fill="none"/>`;
    });
  for (const one of all) {
    const at = where.get(one.id);
    if (!at || lines.includes(one)) continue;
    const [x, y] = at;
    const paint = FILL[colour(one.id)];
    if (one.type === "arrow") {
      const turn = heading(plan, record, n, one.id);
      svg.push(`<path d="M20 0 L-12 11 L-5 0 L-12 -11 Z" fill="${paint}" stroke="#ffffff" stroke-width="1.5" transform="translate(${x} ${y}) rotate(${turn.toFixed(1)}) scale(1.4)"/>`);
    } else if (one.type === "box") {
      svg.push(`<rect x="${x - 40}" y="${y - 22}" width="80" height="44" rx="8" fill="${paint}"/>`);
    } else {
      svg.push(`<circle cx="${x}" cy="${y}" r="15" fill="${paint}" stroke="#ffffff" stroke-width="3"/>`);
    }
    if (one.text.label) svg.push(words(one.text.label, x + 17, y - 13, 26, INK, "bold"));
  }
  return { svg: svg.join(""), high: WIDE };
}

/** An arrow points the way it moves: from where it last was, or at the start to where it goes next. In degrees. */
export function heading(plan: DrawingPlan, record: StepRecord, n: number, id: string): number {
  const at = (step?: Step) => (step ? things(plan, record, step).find((one) => one.id === id)?.entry : undefined);
  const now = at(record.steps[n - 1]);
  const way = (from?: Facts, to?: Facts) => (from && to ? [short(from.x, to.x, record), short(from.y, to.y, record)] : [0, 0]);
  const ways = [
    ...record.steps.slice(0, n - 1).toReversed().map((step) => () => way(at(step), now)),
    ...record.steps.slice(n).map((step) => () => way(now, at(step))),
  ];
  for (const find of ways) {
    const found = find();
    if (found.some((axis) => axis !== 0)) return (Math.atan2(found[1] ?? 0, found[0] ?? 0) * 180) / Math.PI;
  }
  return 0;
}

/** Free positions come from the data, on the same scale in both pictures. Everything else goes on a circle. */
function positions(plan: DrawingPlan, both: StepRecord[], all: Thing[]): Map<string, [number, number]> {
  const placed = all.filter((one) => one.text.x !== undefined && one.text.y !== undefined);
  if (placed.length === 0) {
    const loose = all.filter((one) => one.type !== "line");
    return new Map(loose.map((one, i) => [one.id, ring(i, loose.length)]));
  }
  const size = (both[0]?.example as Facts | undefined)?.size;
  const every = both.flatMap((record) => record.steps.flatMap((step) => things(plan, record, step))).filter((one) => one.text.x !== undefined);
  const range = (axis: "x" | "y") => {
    const values = every.map((one) => Number(one.text[axis]));
    return typeof size === "number" ? [0, size] : [Math.min(...values), Math.max(...values)];
  };
  const [[x0 = 0, x1 = 1], [y0 = 0, y1 = 1]] = [range("x"), range("y")];
  const scale = (WIDE - 90) / Math.max(x1 - x0, y1 - y0);
  return new Map(placed.map((one) => [one.id, [round(40 + (Number(one.text.x) - x0) * scale), round(48 + (Number(one.text.y) - y0) * scale)]]));
}

const ring = (i: number, of: number): [number, number] => [
  round(WIDE / 2 + 180 * Math.sin((2 * Math.PI * i) / of)),
  round(WIDE / 2 - 180 * Math.cos((2 * Math.PI * i) / of)),
];

/** The way from one place to the next, also when it leads across the edge of an area that wraps around. */
function short(from: Json | undefined, to: Json | undefined, record: StepRecord): number {
  const way = Number(to) - Number(from);
  const size = (record.example as Facts).size;
  return typeof size === "number" && Math.abs(way) > size / 2 ? way - Math.sign(way) * size : way;
}

const round = (value: number) => Math.round(value * 10) / 10;

function fill(text: string, facts: Facts): string {
  return text.replaceAll(/\{([^}]+)\}/g, (whole, name: string) => (name in facts ? show(facts[name]) : whole));
}

export function show(value: Json | undefined): string {
  if (typeof value === "number") return String(Math.round(value * 1000) / 1000);
  return Array.isArray(value) ? value.map(show).join(" ") : typeof value === "string" ? value : JSON.stringify(value);
}

function words(text: string, x: number, y: number, size: number, colour: string, weight = "normal"): string {
  const safe = text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return `<text x="${x}" y="${y}" ${FONT} font-size="${size}" font-weight="${weight}" fill="${colour}">${safe}</text>`;
}

function wrap(text: string, most: number): string[] {
  const lines = [""];
  for (const word of text.split(" ")) {
    const last = lines.at(-1) ?? "";
    if (last && last.length + word.length + 1 > most) lines.push(word);
    else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  return lines;
}
