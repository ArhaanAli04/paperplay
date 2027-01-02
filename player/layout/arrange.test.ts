import { describe, expect, test } from "vitest";
import { MADE, type Made } from "../../tests/draw/made.ts";
import { dice, exampleOf, knownConcept, LAYOUT_NAMES } from "../../tests/layouts/examples.ts";
import { DOWN, UP, widthOf } from "../font/measure.ts";
import { fits, readPlan, readRecord } from "../formats/check.ts";
import type { DrawingPlan, StepRecord } from "../formats/types.ts";
import { arrange, sentence, type Shown } from "./arrange.ts";
import { type Box, crosses, inside, meet, type Picture, type Shape, type Word } from "./shapes.ts";
import { type SizeName, SIZES } from "./sizes.ts";

const SIZE_NAMES = ["phone", "laptop"] as const;
const COUNTS = [1, 2, 3, 4];

const boxOf = (shape: Exclude<Shape, { type: "line" }>): Box => ("r" in shape ? { x: shape.x - shape.r, y: shape.y - shape.r, width: 2 * shape.r, height: 2 * shape.r } : shape);
const wordBox = ({ x, y, width, size }: Word): Box => ({ x, y: y - size * UP, width, height: size * (UP + DOWN) });

/** From a label to the edge of a dot. Worked out here once more, so that a mistake in the layout can't hide itself. */
const apart = (label: Box, dot: Box) => {
  const [x, y] = [dot.x + dot.width / 2, dot.y + dot.height / 2];
  return Math.hypot(x - Math.max(label.x, Math.min(x, label.x + label.width)), y - Math.max(label.y, Math.min(y, label.y + label.height))) - dot.width / 2;
};

/** Everything that is wrong with a picture, in words. Moving parts may touch each other. */
function wrongWith(picture: Picture, moving = false): string[] {
  const wrong: string[] = [];
  for (const { shapes, labels, ...room } of picture.panels) {
    const solid = shapes.flatMap((shape) => (shape.type === "line" ? [] : [{ id: shape.id, type: shape.type, box: boxOf(shape), holder: shape.inside, open: shape.type === "box" && shape.open }]));
    const words = labels.map((label) => ({ id: label.of, box: wordBox(label) }));
    const holds = (outer: string, id: string): boolean => {
      const holder = solid.find((one) => one.id === id)?.holder;
      return holder !== undefined && (holder === outer || holds(outer, holder));
    };
    for (const { id, box, holder } of solid) {
      if (!inside(box, room)) wrong.push(`${id} leaves the picture`);
      const home = solid.find((one) => one.id === holder)?.box;
      if (holder !== undefined && (!home || !inside({ ...box, x: box.x - home.x, y: box.y - home.y }, home, 2))) wrong.push(`${id} leaves ${holder}`);
    }
    for (const { id, box } of words) if (!inside(box, room)) wrong.push(`the label of ${id} leaves the picture`);
    for (const [i, a] of solid.entries()) if (!moving) for (const b of solid.slice(i + 1)) if (meet(a.box, b.box) && !holds(a.id, b.id) && !holds(b.id, a.id)) wrong.push(`${a.id} lies on ${b.id}`);
    for (const [i, a] of words.entries()) for (const b of words.slice(i + 1)) if (meet(a.box, b.box)) wrong.push(`the label of ${a.id} lies on the label of ${b.id}`);
    for (const a of words) {
      for (const b of solid) {
        const own = a.id === b.id && (b.type === "box" || b.type === "cell");
        if (!own && meet(a.box, b.box) && !holds(b.id, a.id)) wrong.push(`the label of ${a.id} lies on ${b.id}`);
        if (a.id !== b.id && (b.type === "dot" || b.type === "pointer")) {
          const home = solid.find(({ id }) => id === a.id);
          if (home && (home.type === "dot" || home.type === "pointer") && apart(a.box, b.box) < apart(a.box, home.box) + 2) wrong.push(`the label of ${a.id} isn't clearly closer to ${a.id} than to ${b.id}`);
        }
        if (own && !inside({ ...a.box, x: a.box.x - b.box.x, y: a.box.y - b.box.y }, b.box)) wrong.push(`the label of ${a.id} is larger than its box`);
      }
    }
  }
  const around = [...picture.lines, ...picture.names, ...picture.numbers, ...picture.sentences].map((one) => ({ id: one.text, box: wordBox(one) }));
  const all = [...around, ...picture.panels.map((panel) => ({ id: panel.approach, box: panel }))];
  for (const { id, box } of all) if (!inside(box, picture, -0.5)) wrong.push(`"${id}" leaves the whole picture`);
  for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) if (meet(a.box, b.box, -0.5)) wrong.push(`"${a.id}" lies on "${b.id}"`);
  return wrong;
}

const times = (count: number, shown: Shown[]) => Array.from({ length: count }, (_, i) => shown[i % shown.length]).flatMap((one) => (one ? [one] : []));

describe.each(LAYOUT_NAMES)("the layout %s", (layout) => {
  test("60 random examples, both sizes, one to four pictures: nothing overlaps and nothing leaves", { timeout: 60_000 }, () => {
    const refused: string[] = [];
    let drawn = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const { plan, record } = exampleOf(layout, 1 + (seed % 12), seed);
      const text = JSON.stringify(record);
      expect(readPlan(JSON.stringify(plan))).toMatchObject({ ok: true });
      expect(readRecord(text)).toMatchObject({ ok: true });
      expect(fits(plan, [record])).toEqual([]);
      for (const size of SIZE_NAMES) {
        for (const count of COUNTS) {
          const shown = times(count, [{ name: "One", record }]);
          const arranged = arrange(plan, shown, size);
          if (!arranged.ok) {
            refused.push(...arranged.problems);
            continue;
          }
          drawn++;
          expect(wrongWith(arranged.at(1)), `${layout}, seed ${seed}, ${size}, ${count}`).toEqual([]);
          if (count === 2) {
            const again = arrange(plan, shown, size);
            expect(again.ok && again.at(1)).toEqual(arranged.at(1));
          }
        }
      }
    }
    // Eleven bars in a quarter of a phone don't fit, and the layout says so. Everything else has to work
    for (const problem of refused) expect(problem).toMatch(layout === "column" ? /^On a phone: 1[12] bars need/ : /^$/);
    expect(refused.length).toBeLessThan(drawn / 10);
  });
});

describe.each(["route", "next-word", "birds"])("the known concept %s", (id) => {
  const { plan, shown } = knownConcept(id);

  test.each(SIZE_NAMES.flatMap((size) => COUNTS.map((count) => [size, count] as const)))("fits on a %s with %d pictures, at every step", (size, count) => {
    const arranged = arrange(plan, times(count, shown), size);
    if (!arranged.ok) throw new Error(arranged.problems.join(" "));
    const first = arranged.at(1);
    expect(first.width).toBe(SIZES[size].width);
    for (let n = 1; n <= arranged.steps; n++) {
      const picture = arranged.at(n);
      expect(wrongWith(picture, id === "birds")).toEqual([]);
      // Nothing around the pictures jumps from step to step
      expect([picture.height, picture.lines, picture.names, picture.panels.map(({ x, y, width, height }) => [x, y, width, height])]).toEqual([
        first.height,
        first.lines,
        first.names,
        first.panels.map(({ x, y, width, height }) => [x, y, width, height]),
      ]);
    }
  });

  test("the same parts have the same places in every picture", () => {
    if (id === "birds") return;
    const arranged = arrange(plan, shown, "phone");
    const [a, b] = arranged.ok ? arranged.at(1).panels : [];
    expect(a?.shapes).toEqual(b?.shapes);
    expect(a?.labels).toEqual(b?.labels);
  });
});

test("an approach that finishes early stays at its last step", () => {
  const { plan, shown } = knownConcept("route");
  const arranged = arrange(plan, shown, "phone");
  if (!arranged.ok) throw new Error(arranged.problems.join(" "));
  expect(arranged.steps).toBe(10);
  expect(arranged.at(10).numbers.map(({ text }) => text)).toEqual(["9 places checked", "5 places checked"]);
  expect(arranged.at(1).numbers.map(({ text }) => text)).toEqual(["1 place checked", "1 place checked"]);
  expect(arranged.at(1).lines.map(({ text }) => text)).toEqual(["Find the shortest way from K to L.", "Each dot is a place, and each line is a road."]);
});

describe("things that move", () => {
  const plan: DrawingPlan = {
    version: 1,
    problem: "Where does it fly?",
    shapes: "Each arrow is a bird.",
    parts: [{ id: "bird-{id}", for: "step.birds", type: "arrow", x: "{x}", y: "{y}", heading: "movement" }],
    layout: { type: "free", shared: true },
    looks: { move: [] },
    say: { move: "It flies {way}." },
    number: { from: "count", percent: "done" },
  };
  const flight = (places: [number, number][]): StepRecord => ({
    version: 1,
    approach: "one",
    example: {},
    settings: {},
    units: { count: "percent", way: "percent" },
    // A second bird that stands still in the corners keeps the picture as large as the area
    steps: places.map(([x, y], i) => ({ n: i + 1, kind: "move", facts: { way: i, birds: [{ id: 0, x, y }, { id: 1, x: 0, y: 0 }, { id: 2, x: 20, y: 20 }] }, count: i })),
    result: {},
  });
  const angles = (places: [number, number][]) => {
    const arranged = arrange(plan, [{ name: "One", record: flight(places) }], "phone");
    if (!arranged.ok) throw new Error(arranged.problems.join(" "));
    return places.map((_, i) => {
      const shape = arranged.at(i + 1).panels[0]?.shapes.find(({ id }) => id === "bird-0");
      return shape?.type === "pointer" ? Math.round(shape.angle) : undefined;
    });
  };

  test("an arrow points the way it came, and at first the way it goes", () => {
    expect(angles([[5, 5], [6, 5], [6, 6], [5, 6]])).toEqual([0, 0, 90, 180]);
  });

  test("leaving on one side and coming back on the other isn't a turn", () => {
    expect(angles([[18, 5], [19.5, 5], [0.5, 5], [2, 5]])).toEqual([0, 0, 0, 0]);
  });

  test("a percentage gets its sign, and a sentence its capital letter", () => {
    const arranged = arrange(plan, [{ name: "One", record: flight([[1, 1], [2, 2]]) }], "phone");
    const picture = arranged.ok ? arranged.at(2) : undefined;
    expect(picture?.numbers[0]?.text).toBe("1% done");
    expect(picture?.sentences[0]?.text).toBe("It flies 1%.");
    for (const [way, says] of [["bed", "Bed is out."], ["x", "x is out."], ["bedRoom", "bedRoom is out."], ["the moon", "The moon is out."]] as const) {
      const record = flight([[1, 1], [2, 2]]);
      const steps = record.steps.map((step) => ({ ...step, facts: { ...step.facts, way } }));
      expect(sentence({ ...plan, say: { move: "{way} is out." } }, { ...record, units: {}, steps }, 1)).toBe(says);
    }
    // A real model wrote the sign as well, and then the word
    for (const say of ["It flies {count}%.", "It flies {count} %.", "It flies {count} percent."]) expect(sentence({ ...plan, say: { move: say } }, flight([[1, 1], [2, 2]]), 1)).toBe("It flies 1%.");
  });
});

describe("what doesn't fit is said, not squeezed", () => {
  const problems = (layout: (typeof LAYOUT_NAMES)[number], count: number, change: (one: { plan: DrawingPlan; record: StepRecord }) => void = () => {}, size: SizeName = "phone") => {
    const one = exampleOf(layout, count, 1);
    change(one);
    const arranged = arrange(one.plan, times(2, [{ name: "One", record: one.record }]), size);
    return arranged.ok ? [] : arranged.problems;
  };
  const first = (plan: DrawingPlan) => plan.parts[0] ?? { id: "", for: "", type: "dot" };

  test("too many in a row", () => {
    expect(problems("row", 20)).toEqual([expect.stringMatching(/^On a phone: 20 parts in a row need \d+ pixels, and there are 358\.$/)]);
    expect(problems("row", 12, undefined, "laptop")).toEqual([]);
  });

  test("two places on top of each other", () => {
    expect(
      problems("free", 3, ({ record }) => {
        record.example = { things: [{ name: "A", x: 1, y: 1 }, { name: "B", x: 1, y: 1 }, { name: "C", x: 9, y: 9 }], lines: [] };
      }),
    ).toEqual(['On a phone: "it-A" and "it-B" lie on each other.']);
  });

  test("a label that is longer than the picture is wide", () => {
    expect(
      problems("network", 4, ({ plan }) => {
        first(plan).label = "a very long name for {name} that nobody can read";
      }),
    ).toEqual([expect.stringMatching(/^On a phone: .*(needs \d+ pixels|larger than the picture)/)]);
  });

  test("lines that aren't a tree", () => {
    const lines = (all: [string, string][]) => problems("tree", 4, ({ record }) => Object.assign(record.example, { lines: all }));
    expect(lines([["A", "B"], ["A", "C"], ["B", "D"], ["C", "D"]])).toEqual([`On a phone: this isn't a tree, because two lines lead to "it-D".`]);
    expect(lines([["B", "C"], ["C", "D"], ["D", "B"]])).toEqual(["On a phone: this isn't a tree, because its lines go round in a circle."]);
  });

  test("bars in a circle, and bars below zero", () => {
    expect(problems("circle", 4, ({ plan }) => Object.assign(first(plan), { type: "bar", size: "{size}" }))).toEqual(['On a phone: bars need the layout "row" or "column".']);
    expect(problems("column", 1, ({ record }) => Object.assign(record.example, { things: [{ name: "A", size: -1 }] }))).toEqual(["On a phone: a bar can't show an amount below zero."]);
  });

  test("a word that is wider than its picture", () => {
    const { plan, record } = exampleOf("circle", 3, 2);
    const arranged = arrange(plan, times(2, [{ name: "Donaudampfschifffahrtsgesellschaft", record }]), "phone");
    expect(arranged.ok ? [] : arranged.problems).toEqual(['On a phone: a word in "Donaudampfschifffahrtsgesellschaft" is wider than 173 pixels.']);
  });
});

test("a row that is too long for half a phone gets the whole width, and the pictures go below each other", () => {
  const places = (count: number) => {
    const { plan, record } = exampleOf("row", count, 1);
    const arranged = arrange(plan, times(2, [{ name: "One", record }]), "phone");
    return arranged.ok ? arranged.at(1).panels.map(({ x, width }) => [x, width]) : arranged.problems;
  };
  expect(places(5)).toEqual([[0, 173], [185, 173]]);
  expect(places(9)).toEqual([[0, 358], [0, 358]]);
});

describe("boxes that hold other parts", () => {
  const holding = (layout: "row" | "column" | "grid" | "tree" | "circle" | "network", type: "box" | "dot", seed: number, deep: boolean) => {
    const random = dice(seed);
    const holders = Array.from({ length: 1 + Math.floor(random() * 3) }, (_, i) => ({ id: `h${i}` }));
    const steps = Array.from({ length: 4 }, (_, n) => {
      const held = holders.flatMap(({ id }, h) => Array.from({ length: Math.floor(random() * 5) }, (_two, i) => ({ id: `${h}-${i}`, holder: id, size: Math.floor(random() * 99) })));
      const inner = deep ? held.filter((_one, i) => i % 2 === 0).map(({ id }) => ({ id: `in-${id}`, holder: `held-${id}` })) : [];
      return { n: n + 1, kind: "step", facts: { held, inner }, count: n };
    });
    const plan: DrawingPlan = {
      version: 1,
      problem: "What is in which box?",
      shapes: "Boxes hold parts.",
      parts: [
        // On purpose the inner parts come first, so that nothing depends on the order
        ...(deep ? [{ id: "in-{id}", for: "step.inner", type: "dot" as const, inside: "{holder}" }] : []),
        { id: "held-{id}", for: "step.held", type: type, label: "{size}", inside: "{holder}" },
        { id: "{id}", for: "example.holders", type: "box" as const, ...(seed % 2 ? { label: "{id}" } : {}) },
      ],
      layout: { type: layout, shared: true },
      looks: { step: [] },
      say: { step: "Something moves." },
      number: { from: "count", one: "move", many: "moves" },
    };
    const record: StepRecord = { version: 1, approach: "one", example: { holders }, settings: {}, steps, result: {} };
    expect(readPlan(JSON.stringify(plan))).toMatchObject({ ok: true });
    expect(fits(plan, [record])).toEqual([]);
    return { plan, record };
  };

  test.each(["row", "column", "grid", "tree", "circle", "network"] as const)("random ones in the layout %s: every part stays in its box, and the boxes don't jump", { timeout: 30_000 }, (layout) => {
    let [drawn, refused] = [0, 0];
    for (let seed = 1; seed <= 24; seed++) {
      const deep = seed % 3 === 0;
      const { plan, record } = holding(layout, seed % 4 === 1 && !deep ? "dot" : "box", seed, deep);
      for (const size of SIZE_NAMES) {
        for (const count of [1, 2, 4]) {
          const arranged = arrange(plan, times(count, [{ name: "One", record }]), size);
          if (!arranged.ok) {
            refused++;
            expect(arranged.problems.join(" ")).toMatch(/pixels|don't fit|larger than the picture|lie on each other|no room/);
            continue;
          }
          drawn++;
          const homes = (n: number) => arranged.at(n).panels[0]?.shapes.flatMap((shape) => (shape.id.startsWith("h") && !shape.id.startsWith("held") && shape.type === "box" ? [boxOf(shape)].map(({ x, y, width, height }) => [x, y, width, height]) : []));
          for (let n = 1; n <= arranged.steps; n++) {
            expect(wrongWith(arranged.at(n)), `${layout}, seed ${seed}, ${size}, ${count}, step ${n}`).toEqual([]);
            expect(homes(n)).toEqual(homes(1));
          }
        }
      }
    }
    expect(drawn / (drawn + refused)).toBeGreaterThan(0.8);
  });

  test("boxes that hold each other, and bars in a box, are refused", () => {
    const { plan, record } = exampleOf("row", 2, 1);
    const [part] = plan.parts;
    if (!part) throw new Error("There is no part.");
    record.example = { things: [{ name: "A", size: 1, in: "B" }, { name: "B", size: 2, in: "A" }], lines: [] };
    plan.parts = [{ ...part, inside: "it-{in}" }];
    const round = arrange(plan, [{ name: "One", record }], "phone");
    expect(round.ok ? [] : round.problems).toEqual(["On a phone: two boxes can't hold each other."]);
    record.example = { things: [{ name: "A" }], bars: [{ name: "B", size: 2, in: "A" }] };
    plan.parts = [{ id: "it-{name}", for: "example.things", type: "box" }, { id: "bar-{name}", for: "example.bars", type: "bar", size: "{size}", inside: "it-{in}" }];
    const bars = arrange(plan, [{ name: "One", record }], "phone");
    expect(bars.ok ? [] : bars.problems).toEqual(["On a phone: a box can't hold bars."]);
  });
});

describe("tables", () => {
  const table = (fields: { x: number; y: number; text: string }[], size: SizeName = "phone", count = 1) => {
    const { plan, record } = exampleOf("grid", 1, 1);
    plan.parts = [{ id: "field-{x}-{y}", for: "example.things", type: "grid", label: "{text}", x: "{x}", y: "{y}" }];
    record.example = { things: fields.map(({ x, y, text }) => ({ x, y, text })), lines: [] };
    return arrange(plan, times(count, [{ name: "One", record }]), size);
  };

  test("fields stand in their own column and row, and touch each other", () => {
    const arranged = table([{ x: 3, y: 1, text: "a" }, { x: 4, y: 1, text: "b" }, { x: 3, y: 2, text: "c" }]);
    if (!arranged.ok) throw new Error(arranged.problems.join(" "));
    const [a, b, c] = (arranged.at(1).panels[0]?.shapes ?? []).map((shape) => (shape.type === "line" ? undefined : boxOf(shape)));
    expect(b?.x).toBe((a?.x ?? 0) + (a?.width ?? 0));
    expect(b?.y).toBe(a?.y);
    expect(c?.x).toBe(a?.x);
    expect(c?.y).toBe((a?.y ?? 0) + (a?.height ?? 0));
  });

  test("8 by 8 fits on a phone also four times, and 28 by 28 without text fits once", () => {
    const board = (side: number, text: string) => Array.from({ length: side * side }, (_, i) => ({ x: i % side, y: Math.floor(i / side), text }));
    const chess = table(board(8, "Q"), "phone", 4);
    expect(chess.ok ? wrongWith(chess.at(1)) : chess.problems).toEqual([]);
    const { plan, record } = exampleOf("grid", 1, 1);
    plan.parts = [{ id: "field-{x}-{y}", for: "example.things", type: "grid", x: "{x}", y: "{y}" }];
    record.example = { things: board(28, ""), lines: [] };
    const image = arrange(plan, [{ name: "One", record }], "phone");
    expect(image.ok || image.problems).toBe(true);
  });

  test("two parts in one field, and half a column, are refused", () => {
    const problems = (one: ReturnType<typeof table>) => (one.ok ? [] : one.problems);
    expect(problems(table([{ x: 1, y: 1, text: "a" }, { x: 1.5, y: 1, text: "b" }]))).toEqual(["On a phone: a column and a row have to be whole numbers."]);
    expect(problems(table(Array.from({ length: 40 }, (_, x) => ({ x, y: 0, text: "12" }))))).toEqual([expect.stringMatching(/^On a phone: 40 columns need \d+ pixels, and there are 358\.$/)]);
  });
});

test.each(Object.entries(MADE))("the made concept %s fits at both sizes and at every step", (_, make) => {
  const { plan, shown } = make();
  expect(readPlan(JSON.stringify(plan))).toMatchObject({ ok: true });
  for (const { record } of shown) expect(readRecord(JSON.stringify(record))).toMatchObject({ ok: true });
  expect(fits(plan, shown.map(({ record }) => record))).toEqual([]);
  for (const size of SIZE_NAMES) {
    const arranged = arrange(plan, shown, size);
    if (!arranged.ok) throw new Error(arranged.problems.join(" "));
    for (let n = 1; n <= arranged.steps; n++) expect(wrongWith(arranged.at(n))).toEqual([]);
  }
});

test("the made concepts are right: the known counts of missing pages, and the same answer from every approach", () => {
  const last = (make: () => Made) => make().shown.map(({ record }) => record.steps.at(-1));
  expect(last(MADE.memory).map((step) => step?.count)).toEqual([9, 10, 7]);
  expect(last(MADE.leader).map((step) => [step?.facts.best, step?.count])).toEqual([[8, 64], [8, 20]]);
  expect(MADE.sorting().shown.map(({ record }) => record.result.list)).toEqual([[10, 20, 30, 50, 60, 70], [10, 20, 30, 50, 60, 70]]);
  expect(last(MADE.search)[0]?.facts).toEqual({ guess: 23 });
  expect(MADE.words().shown[0]?.record.result).toEqual({ cost: 2 });
});

test("longer bars mean more, also across two pictures", () => {
  const { plan, record } = exampleOf("column", 1, 1);
  const small = { ...record, example: { things: [{ name: "A", size: 10 }], lines: [] } };
  const large = { ...record, example: { things: [{ name: "A", size: 40 }], lines: [] } };
  const arranged = arrange(plan, [{ name: "One", record: small }, { name: "Two", record: large }], "phone");
  const long = arranged.ok ? arranged.at(1).panels.map(({ shapes: [bar] }) => (bar?.type === "bar" ? bar.width : 0)) : [];
  expect((long[1] ?? 0) / (long[0] ?? 1)).toBeCloseTo(4, 1);
});

test("a text is as wide as its letters, and a letter that the font lacks counts as wide", () => {
  expect(widthOf("ab", 10, 400)).toBeCloseTo(widthOf("a", 10, 400) + widthOf("b", 10, 400));
  expect(widthOf("a", 10, 600)).toBeGreaterThan(widthOf("a", 10, 400));
  expect(widthOf("😀", 10, 400)).toBe(13);
});

test("a line through a box", () => {
  const box = { x: 10, y: 10, width: 10, height: 10 };
  expect(crosses(0, 0, 30, 30, box)).toBe(true);
  expect(crosses(0, 0, 30, 5, box)).toBe(false);
  expect(crosses(15, 0, 15, 9, box)).toBe(false);
});
