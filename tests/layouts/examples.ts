/** Made-up examples for the tests and the sheet: for each layout, a plan and a record with as many parts as wanted. */
import { readFileSync } from "node:fs";
import { type Checked, readPlan, readRecord } from "../../player/formats/check.ts";
import type { DrawingPlan, Part, StepRecord } from "../../player/formats/types.ts";

export const LAYOUT_NAMES = ["free", "row", "column", "grid", "tree", "circle", "network"] as const;
export type LayoutName = (typeof LAYOUT_NAMES)[number];

/** Chance that can be repeated: the same number gives the same example. */
export function dice(seed: number): () => number {
  let state = seed * 2_654_435_761;
  return () => {
    state = (Math.imul(state ^ (state >>> 15), 2_246_822_519) + 0x9e37_79b9) | 0;
    return ((state ^ (state >>> 13)) >>> 0) / 4_294_967_296;
  };
}

const WORDS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T"];

/** Dots that have a place of their own, at least a tenth of the map apart. */
function spots(count: number, random: () => number): { name: string; x: number; y: number; size: number }[] {
  const all: { name: string; x: number; y: number; size: number }[] = [];
  for (let tries = 0; all.length < count && tries < 5000; tries++) {
    const [x, y] = [Math.round(random() * 1000) / 10, Math.round(random() * 1000) / 10];
    if (all.every((one) => Math.hypot(one.x - x, one.y - y) > 17)) all.push({ name: WORDS[all.length] ?? "Z", x, y, size: 1 + Math.floor(random() * 50) });
  }
  return all;
}

const PARTS: Record<LayoutName, Part> = {
  free: { id: "it-{name}", for: "example.things", type: "dot", label: "{name}", x: "{x}", y: "{y}" },
  row: { id: "it-{name}", for: "example.things", type: "box", label: "{size}" },
  column: { id: "it-{name}", for: "example.things", type: "bar", label: "{name}", size: "{size}" },
  grid: { id: "it-{name}", for: "example.things", type: "grid", label: "{size}" },
  tree: { id: "it-{name}", for: "example.things", type: "box", label: "{name}" },
  circle: { id: "it-{name}", for: "example.things", type: "dot", label: "{name}" },
  network: { id: "it-{name}", for: "example.things", type: "dot", label: "{name}" },
};

const SHAPES: Record<LayoutName, string> = {
  free: "Each dot is a place, and each line is a road.",
  row: "Each box is a number in the list.",
  column: "Each bar is a word. The longer it is, the likelier the word.",
  grid: "Each square is a field of the board.",
  tree: "Each box is a choice, and the lines lead to the next ones.",
  circle: "Each dot is a computer in the ring.",
  network: "Each dot is a person, and each line is a friendship.",
};

const nameOf = (i: number) => WORDS[i] ?? "Z";

/** Lines between the parts: a tree, a ring, or a net in which everything hangs together. */
function joins(layout: LayoutName, count: number, random: () => number): [string, string][] {
  if (layout === "circle") return Array.from({ length: count > 2 ? count : 0 }, (_, i) => [nameOf(i), nameOf((i + 1) % count)]);
  if (layout !== "tree" && layout !== "network" && layout !== "free") return [];
  const lines = Array.from({ length: count - 1 }, (_, i): [string, string] => [nameOf(layout === "tree" ? Math.floor(i / 2) : Math.floor(random() * (i + 1))), nameOf(i + 1)]);
  if (layout === "tree") return lines;
  for (let i = 0; i < count / 3; i++) {
    const [a, b] = [Math.floor(random() * count), Math.floor(random() * count)];
    if (a !== b && !lines.some((line) => line.includes(nameOf(a)) && line.includes(nameOf(b)))) lines.push([nameOf(a), nameOf(b)]);
  }
  return lines;
}

export function exampleOf(layout: LayoutName, count: number, seed: number): { plan: DrawingPlan; record: StepRecord } {
  const random = dice(seed);
  const things = layout === "free" ? spots(count, random) : Array.from({ length: count }, (_, i) => ({ name: WORDS[i] ?? "Z", x: 0, y: 0, size: 1 + Math.floor(random() * 50) }));
  const lines = joins(layout, things.length, random);
  const steps = things.map(({ name }, i) => ({ n: i + 1, kind: "look", facts: { name }, count: i + 1 }));
  return {
    plan: {
      version: 1,
      problem: `The layout “${layout}”.`,
      shapes: SHAPES[layout],
      parts: [{ ...PARTS[layout] }, ...(lines.length > 0 ? [{ id: "line-{0}-{1}", for: "example.lines", type: "line" as const, from: "it-{0}", to: "it-{1}" }] : [])],
      layout: { type: layout, shared: true },
      looks: { look: [{ part: "it-{name}", colour: "active" }] },
      say: { look: "Looks at {name}." },
      number: { from: "count", one: "part looked at", many: "parts looked at" },
    },
    record: { version: 1, approach: "one", example: { things, lines }, settings: {}, steps, result: {} },
  };
}

function good<T>(checked: Checked<T>): T {
  if (!checked.ok) throw new Error(checked.problems.join(" "));
  return checked.value;
}

/** One of tests/known-concepts/, with its hand-written plan and the real records. */
export function knownConcept(id: string): { title: string; plan: DrawingPlan; shown: { name: string; record: StepRecord }[] } {
  const file = (name: string) => readFileSync(new URL(`../known-concepts/${id}/${name}`, import.meta.url), "utf8");
  const about: { title: string; approaches: { id: string; name: string }[] } = JSON.parse(file("about.json"));
  const shown = about.approaches.map(({ id: approach, name }) => ({ name, record: good(readRecord(file(`${approach}.record.json`))) }));
  return { title: about.title, plan: good(readPlan(file("plan.json"))), shown };
}
