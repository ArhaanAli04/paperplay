import { describe, expect, test } from "vitest";
import { exampleOf, knownConcept, LAYOUT_NAMES } from "../../tests/layouts/examples.ts";
import { DOWN, UP, widthOf } from "../font/measure.ts";
import { fits, readPlan, readRecord } from "../formats/check.ts";
import type { DrawingPlan, StepRecord } from "../formats/types.ts";
import { arrange, type Shown } from "./arrange.ts";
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
    const solid = shapes.flatMap((shape) => (shape.type === "line" ? [] : [{ id: shape.id, type: shape.type, box: boxOf(shape) }]));
    const words = labels.map((label) => ({ id: label.of, box: wordBox(label) }));
    for (const { id, box } of solid) if (!inside(box, room)) wrong.push(`${id} leaves the picture`);
    for (const { id, box } of words) if (!inside(box, room)) wrong.push(`the label of ${id} leaves the picture`);
    for (const [i, a] of solid.entries()) if (!moving) for (const b of solid.slice(i + 1)) if (meet(a.box, b.box)) wrong.push(`${a.id} lies on ${b.id}`);
    for (const [i, a] of words.entries()) for (const b of words.slice(i + 1)) if (meet(a.box, b.box)) wrong.push(`the label of ${a.id} lies on the label of ${b.id}`);
    for (const a of words) {
      for (const b of solid) {
        const own = a.id === b.id && (b.type === "box" || b.type === "cell");
        if (!own && meet(a.box, b.box)) wrong.push(`the label of ${a.id} lies on ${b.id}`);
        if (a.id !== b.id && (b.type === "dot" || b.type === "pointer")) {
          const home = solid.find(({ id }) => id === a.id);
          if (home && apart(a.box, b.box) < apart(a.box, home.box) + 2) wrong.push(`the label of ${a.id} isn't clearly closer to ${a.id} than to ${b.id}`);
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

  test("a percentage gets its sign", () => {
    const arranged = arrange(plan, [{ name: "One", record: flight([[1, 1], [2, 2]]) }], "phone");
    const picture = arranged.ok ? arranged.at(2) : undefined;
    expect(picture?.numbers[0]?.text).toBe("1% done");
    expect(picture?.sentences[0]?.text).toBe("It flies 1%.");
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
