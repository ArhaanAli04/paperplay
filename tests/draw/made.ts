/**
 * Concepts made by hand, to see whether the parts are enough to draw them. They are as different as possible on purpose:
 * boxes that hold others, a list, bars that change places, a table and a ring. The player knows none of them.
 */
import type { DrawingPlan, Facts, StepRecord } from "../../player/formats/types.ts";
import type { Shown } from "../../player/layout/arrange.ts";

export interface Made {
  title: string;
  plan: DrawingPlan;
  shown: Shown[];
}

/** Collects steps the way a method records them. */
function recording(approach: string, example: Facts, run: (step: (kind: string, facts: Facts, count: number) => void) => Facts): StepRecord {
  const steps: StepRecord["steps"] = [];
  const result = run((kind, facts, count) => steps.push({ n: steps.length + 1, kind, facts: structuredClone(facts), count }));
  return { version: 1, approach, example, settings: {}, steps, result };
}

// ---------------------------------------------------------------- a small memory: boxes that hold a page

const REQUESTS = [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5];
const SLOTS = 3;

type Page = { page: number; since: number; used: number };

/** Each way chooses which of the pages has to go. */
const WAYS: { id: string; name: string; goes: (pages: Page[], next: number[]) => Page | undefined }[] = [
  { id: "first-in", name: "Oldest goes", goes: (pages) => pages.toSorted((a, b) => a.since - b.since)[0] },
  { id: "least-used", name: "Longest unused goes", goes: (pages) => pages.toSorted((a, b) => a.used - b.used)[0] },
  {
    id: "best",
    name: "Knows the future",
    goes: (pages, next) => {
      const until = ({ page }: Page) => (next.includes(page) ? next.indexOf(page) : Infinity);
      return pages.toSorted((a, b) => (until(b) === until(a) ? a.page - b.page : until(b) - until(a)))[0];
    },
  },
];

function memory(): Made {
  const example = { requests: REQUESTS, slots: Array.from({ length: SLOTS }, (_, i) => ({ slot: i + 1 })) };
  const shown = WAYS.map(({ id, name, goes }) => ({
    name,
    record: recording(id, example, (step) => {
      const slots: (Page | undefined)[] = Array.from({ length: SLOTS }, () => undefined);
      let missing = 0;
      for (const [now, page] of REQUESTS.entries()) {
        const pages = slots.flatMap((one) => (one ? [one] : []));
        const held = () => slots.flatMap((one, i) => (one ? [{ page: one.page, slot: i + 1 }] : []));
        const there = pages.find((one) => one.page === page);
        if (there) {
          there.used = now;
          step("hit", { page, held: held() }, missing);
          continue;
        }
        missing++;
        const old = pages.length < SLOTS ? undefined : goes(pages, REQUESTS.slice(now + 1));
        const slot = slots.indexOf(old);
        slots[slot] = { page, since: now, used: now };
        step(old ? "swap" : "load", { page, slot: slot + 1, ...(old ? { old: old.page } : {}), held: held() }, missing);
      }
      return { missing };
    }),
  }));
  return {
    title: "Which page makes room?",
    shown,
    plan: {
      version: 1,
      problem: "A small memory holds only 3 pages. Which one has to make room?",
      shapes: "Each frame is a place in the memory, and the number in it is a page.",
      parts: [
        { id: "slot-{slot}", for: "example.slots", type: "box" },
        { id: "page-{page}", for: "step.held", type: "box", label: "{page}", inside: "slot-{slot}" },
      ],
      layout: { type: "row", shared: true },
      looks: {
        load: [{ part: "slot-{slot}", colour: "active" }, { part: "page-{page}", colour: "active" }],
        swap: [{ part: "slot-{slot}", colour: "active" }, { part: "page-{page}", colour: "active" }],
        hit: [{ part: "page-{page}", colour: "active" }],
      },
      say: { load: "{page} goes into a free place.", swap: "{page} takes the place of {old}.", hit: "{page} is already there." },
      number: { from: "count", one: "page missing", many: "pages missing" },
    },
  };
}

// ---------------------------------------------------------------- finding a number: a list whose fields touch

function search(): Made {
  const numbers = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91];
  const wanted = 23;
  const record = recording("halves", { numbers, wanted }, (step) => {
    let [low, high, count] = [0, numbers.length - 1, 0];
    while (low <= high) {
      const middle = Math.floor((low + high) / 2);
      const guess = numbers[middle] ?? 0;
      count++;
      if (guess === wanted) {
        step("found", { guess }, count);
        return { place: middle };
      }
      step(guess < wanted ? "small" : "large", { guess, out: guess < wanted ? numbers.slice(low, middle + 1) : numbers.slice(middle, high + 1) }, count);
      if (guess < wanted) low = middle + 1;
      else high = middle - 1;
    }
    return { place: -1 };
  });
  return {
    title: "Binary search",
    shown: [{ name: "Cut in half", record }],
    plan: {
      version: 1,
      problem: "Find {wanted} in a sorted list, with as few looks as possible.",
      shapes: "Each field is a number of the list.",
      parts: [{ id: "field-{value}", for: "example.numbers", type: "grid", label: "{value}" }],
      layout: { type: "row", shared: true },
      looks: {
        small: [{ path: "{out}", colour: "rejected" }, { part: "field-{guess}", colour: "active" }],
        large: [{ path: "{out}", colour: "rejected" }, { part: "field-{guess}", colour: "active" }],
        found: [{ part: "field-{guess}", colour: "result" }],
      },
      say: { small: "{guess} is too small.", large: "{guess} is too large.", found: "Found {guess}." },
      number: { from: "count", one: "look", many: "looks" },
    },
  };
}

// ---------------------------------------------------------------- sorting: bars that change places

const bars = (list: number[]) => list.map((size) => ({ size }));

function sorting(): Made {
  const start = [50, 20, 70, 10, 60, 30];
  const bubble = recording("neighbours", { start }, (step) => {
    const list = [...start];
    let count = 0;
    for (let end = list.length - 1; end > 0; end--) {
      for (let i = 0; i < end; i++) {
        const [a = 0, b = 0] = [list[i], list[i + 1]];
        if (a > b) [list[i], list[i + 1]] = [b, a];
        step("look", { a, b, list: bars(list) }, ++count);
      }
    }
    step("done", { list: bars(list) }, count);
    return { list };
  });
  const insertion = recording("one-by-one", { start }, (step) => {
    const list = [...start];
    let count = 0;
    for (let i = 1; i < list.length; i++) {
      for (let k = i; k > 0; k--) {
        const [a = 0, b = 0] = [list[k - 1], list[k]];
        if (a > b) [list[k - 1], list[k]] = [b, a];
        step("look", { a, b, list: bars(list) }, ++count);
        if (a <= b) break;
      }
    }
    step("done", { list: bars(list) }, count);
    return { list };
  });
  return {
    title: "Sorting",
    shown: [{ name: "Swap neighbours", record: bubble }, { name: "One by one", record: insertion }],
    plan: {
      version: 1,
      problem: "Put these numbers in order, the smallest first.",
      shapes: "Each bar is a number. The longer it is, the larger the number.",
      parts: [{ id: "bar-{size}", for: "step.list", type: "bar", size: "{size}", label: "{size}" }],
      layout: { type: "row", shared: true },
      looks: { look: [{ part: "bar-{a}", colour: "active" }, { part: "bar-{b}", colour: "active" }], done: [{ part: "bar-*", colour: "result" }] },
      say: { look: "Compares {a} and {b}.", done: "All in order." },
      number: { from: "count", one: "comparison", many: "comparisons" },
    },
  };
}

// ---------------------------------------------------------------- how far apart two words are: a table

function words(): Made {
  const [from, to] = ["boat", "coats"];
  const letters = [
    ...Array.from(to, (letter, i) => ({ id: `top${i}`, letter, x: i + 2, y: 0 })),
    ...Array.from(from, (letter, i) => ({ id: `side${i}`, letter, x: 0, y: i + 2 })),
  ];
  const record = recording("table", { from, to, letters }, (step) => {
    const fields: { x: number; y: number; cost: number }[] = [];
    const cost = (x: number, y: number) => fields.find((one) => one.x === x && one.y === y)?.cost ?? Infinity;
    const put = (x: number, y: number, value: number) => fields.push({ x, y, cost: value });
    for (let y = 1; y <= from.length + 1; y++) {
      for (let x = 1; x <= to.length + 1; x++) {
        const same = from[y - 2] === to[x - 2];
        put(x, y, x === 1 ? y - 1 : y === 1 ? x - 1 : Math.min(cost(x - 1, y) + 1, cost(x, y - 1) + 1, cost(x - 1, y - 1) + (same ? 0 : 1)));
      }
      step("row", { row: y, fields }, fields.length);
    }
    const last = { x: to.length + 1, y: from.length + 1 };
    step("done", { ...last, cost: cost(last.x, last.y) }, fields.length);
    return { cost: cost(last.x, last.y) };
  });
  return {
    title: "How different are two words?",
    shown: [{ name: "Fill a table", record }],
    plan: {
      version: 1,
      problem: "How many letters have to change to get from {from} to {to}?",
      shapes: "Each field says how many changes the letters so far need.",
      parts: [
        { id: "letter-{id}", for: "example.letters", type: "label", label: "{letter}", x: "{x}", y: "{y}" },
        { id: "field-{y}-{x}", for: "step.fields", type: "grid", label: "{cost}", x: "{x}", y: "{y}" },
      ],
      layout: { type: "grid", shared: true },
      looks: { row: [{ part: "field-{row}-*", colour: "active" }], done: [{ part: "field-{y}-{x}", colour: "result" }] },
      say: { row: "Fills the next row.", done: "It takes {cost} changes." },
      number: { from: "count", one: "field filled", many: "fields filled" },
    },
  };
}

// ---------------------------------------------------------------- choosing a leader: a ring in which rejected parts are used again

function leader(): Made {
  const ring = [3, 7, 1, 8, 5, 2, 6, 4];
  const joins = ring.map((from, i) => ({ from, to: ring[(i + 1) % ring.length] ?? 0 }));
  const run = (id: string, drops: boolean) =>
    recording(id, { ring, joins }, (step) => {
      let [count, going] = [0, ring.map((number, at) => ({ number, at }))];
      const best = Math.max(...ring);
      while (going.length > 0) {
        const next: typeof going = [];
        for (const { number, at } of going) {
          const to = (at + 1) % ring.length;
          const by = ring[to] ?? 0;
          count++;
          if (by === number) {
            step("pass", { by, number }, count);
          } else if (drops && by > number) step("drop", { by, number }, count);
          else {
            step("pass", { by, number }, count);
            next.push({ number, at: to });
          }
        }
        going = next;
      }
      step("done", { best }, count);
      return { best };
    });
  return {
    title: "Choosing a leader",
    shown: [{ name: "Everyone goes round", record: run("all", false) }, { name: "Drop the smaller", record: run("drop", true) }],
    plan: {
      version: 1,
      problem: "Computers in a ring have to agree on one leader.",
      shapes: "Each dot is a computer. It talks only to the next one.",
      parts: [
        { id: "join-{from}-{to}", for: "example.joins", type: "line", from: "computer-{from}", to: "computer-{to}" },
        { id: "computer-{value}", for: "example.ring", type: "dot", label: "{value}" },
      ],
      layout: { type: "circle", shared: true },
      looks: { pass: [{ part: "computer-{by}", colour: "active" }], drop: [{ part: "computer-{number}", colour: "rejected" }], done: [{ part: "computer-{best}", colour: "result", grow: true }] },
      say: { pass: "{by} passes on number {number}.", drop: "{by} is larger, so {number} is out.", done: "{best} is the leader." },
      number: { from: "count", one: "message sent", many: "messages sent" },
    },
  };
}

/** By their names, so that a test and a page can ask for one. */
export const MADE = { memory, search, sorting, words, leader } satisfies Record<string, () => Made>;
