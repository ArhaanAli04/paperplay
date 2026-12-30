import { describe, expect, test } from "vitest";
import { MADE } from "../../tests/draw/made.ts";
import { everyPart, HALVES, MEANINGS } from "../../tests/draw/parts.ts";
import { exampleOf, knownConcept } from "../../tests/layouts/examples.ts";
import type { DrawingPlan, StepRecord } from "../formats/types.ts";
import { arrange } from "../layout/arrange.ts";
import type { Panel, Picture, Shape } from "../layout/shapes.ts";
import { draw, drawStep, file } from "./draw.ts";
import { type El, el, write } from "./element.ts";
import { type Theme, THEMES } from "./theme.ts";

const SIZES = ["phone", "laptop"] as const;
const LOOKS = ["light", "dark"] as const;
const BOTH = SIZES.flatMap((size) => LOOKS.map((theme) => [size, theme] as const));

/** Every element of a picture, from the outside to the inside. */
const all = (one: El): El[] => [one, ...one.children.flatMap(all)];
const pictureOf = (plan: DrawingPlan, records: StepRecord[], n: number): El => {
  const drawn = drawStep(plan, records.map((record) => ({ name: record.approach, record })), n, "phone", "light");
  if (!drawn.ok) throw new Error(drawn.problems.join(" "));
  return drawn.picture;
};

/** The meaning of each part in one approach, read back from the picture alone. */
function read(picture: El, approach: string): Record<string, string[]> {
  const panel = all(picture).find(({ attrs }) => attrs["data-approach"] === approach);
  const found: Record<string, string[]> = {};
  for (const { attrs } of panel ? all(panel) : []) {
    if (attrs["data-part"] !== undefined) (found[String(attrs["data-colour"])] ??= []).push(String(attrs["data-part"]));
  }
  for (const list of Object.values(found)) list.sort();
  return found;
}

describe("saved pictures", () => {
  // After a change that is meant: npx vitest run player/draw -u, then look at the pictures and at the difference in git
  test.each(BOTH)("every part in every meaning, on a %s in %s", async (size, theme) => {
    for (const half of ["small", "large"] as const) {
      await expect(file(draw(everyPart(size, half), theme), theme)).toMatchFileSnapshot(`../../tests/draw/saved/parts-${half}-${size}-${theme}.svg`);
    }
  });

  test.each(Object.entries(MADE))("%s, on a phone in light and on a laptop in dark", async (id, make) => {
    const { plan, shown } = make();
    const steps = Math.max(...shown.map(({ record }) => record.steps.length));
    for (const [size, theme] of [["phone", "light"], ["laptop", "dark"]] as const) {
      const drawn = drawStep(plan, shown, Math.ceil(steps / 2), size, theme);
      if (!drawn.ok) throw new Error(drawn.problems.join(" "));
      await expect(file(drawn.picture, theme)).toMatchFileSnapshot(`../../tests/draw/saved/made-${id}-${size}.svg`);
    }
  });

  test.each(BOTH)("the first, middle and last step of the shortest route, on a %s in %s", async (size, theme) => {
    const { plan, shown } = knownConcept("route");
    for (const n of [1, 5, 10]) {
      const drawn = drawStep(plan, shown, n, size, theme);
      if (!drawn.ok) throw new Error(drawn.problems.join(" "));
      await expect(file(drawn.picture, theme)).toMatchFileSnapshot(`../../tests/draw/saved/route-${n}-${size}-${theme}.svg`);
    }
  });
});

describe("the shortest route says what its record says", () => {
  const { plan, shown } = knownConcept("route");
  const at = (n: number) => pictureOf(plan, shown.map(({ record }) => record), n);

  test("first step", () => {
    expect(read(at(1), "dijkstra").active).toEqual(["place-K"]);
    expect(read(at(1), "dijkstra").seen).toBeUndefined();
  });

  test("middle step: one searches in every direction, the other has arrived", () => {
    expect(read(at(5), "dijkstra")).toMatchObject({ active: ["place-D"], seen: ["place-A", "place-B", "place-H", "place-K"] });
    expect(read(at(5), "a-star")).toMatchObject({ active: ["place-L"], seen: ["place-A", "place-B", "place-C", "place-K"] });
  });

  test("last step: the same way in both, and what was checked for nothing", () => {
    const way = ["place-A", "place-B", "place-C", "place-K", "place-L", "road-A-B", "road-A-K", "road-B-C", "road-C-L"];
    expect(read(at(10), "dijkstra")).toMatchObject({ result: way, seen: ["place-D", "place-F", "place-H", "place-J"] });
    expect(read(at(10), "a-star").result).toEqual(way);
    expect(read(at(10), "a-star").seen).toBeUndefined();
  });

  test("the start and the goal of the question stand out in every picture", () => {
    const onGround = (picture: El) => all(picture).filter(({ attrs, children }) => attrs["data-label"] !== undefined && children.some(({ tag }) => tag === "rect")).map(({ attrs }) => attrs["data-label"]);
    expect(onGround(at(5))).toHaveLength(4);
    expect(new Set(onGround(at(5)))).toEqual(new Set(["place-K", "place-L"]));
    // A question without the name of a dot marks nothing
    expect(onGround(pictureOf({ ...plan, problem: "Find the shortest way." }, shown.map(({ record }) => record), 5))).toEqual([]);
  });

  test("the values and the count can be read back", () => {
    const picture = at(5);
    const place = all(picture).find(({ attrs }) => attrs["data-part"] === "place-K");
    expect(JSON.parse(String(place?.attrs["data-values"]))).toEqual({ name: "K", x: 87, y: 54 });
    expect(all(picture).filter(({ attrs }) => "data-approach" in attrs).map(({ attrs }) => [attrs["data-approach"], attrs["data-step"], attrs["data-count"]])).toEqual([
      ["dijkstra", 5, 5],
      ["a-star", 5, 5],
    ]);
    expect(picture.attrs["aria-label"]).toContain("a-star: 5 places checked. Checks L.");
  });
});

describe("a meaning is more than a colour", () => {
  /** A picture without its colours. */
  const form = (one: El): unknown => ({ tag: one.tag, attrs: Object.entries(one.attrs).filter(([name]) => name !== "fill" && name !== "stroke" && !name.startsWith("data-")), filled: one.attrs.fill === "none", hollow: one.attrs.fill === THEMES.light.room || one.attrs.fill === THEMES.light.page, children: one.children.map(form) });

  const types = Object.entries(HALVES).flatMap(([half, columns]) => Object.values(columns).map((type) => [type, half === "small" ? "small" : "large"] as const));
  test.each(types)("each meaning of a %s has its own form", (type, half) => {
    const picture = everyPart("phone", half);
    const [panel] = picture.panels;
    if (!panel) throw new Error("There is no picture.");
    const forms = MEANINGS.map((colour) => {
      // All at the same place, so that only the form is left
      const shapes = panel.shapes.filter(({ id }) => id === `${type}-${colour}`).map((shape): Shape => Object.assign({}, shape, shape.type === "line" ? { y1: 0, y2: 0 } : { y: 0 }));
      const labels = panel.labels.filter(({ of }) => of === `${type}-${colour}`).map((label) => Object.assign({}, label, { y: 0 }));
      const one: Panel = { ...panel, shapes, labels };
      return JSON.stringify(form(draw({ ...picture, panels: [one], names: [], sentences: [] }, "light")));
    });
    expect(new Set(forms).size).toBe(MEANINGS.length);
  });

  const brightness = (colour: string) => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
      const part = Number.parseInt(colour.slice(i, i + 2), 16) / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => (Math.max(brightness(a), brightness(b)) + 0.05) / (Math.min(brightness(a), brightness(b)) + 0.05);

  test.each(LOOKS)("in %s, every part and every word stands out from its ground", (name) => {
    const theme: Theme = THEMES[name];
    for (const colour of MEANINGS) expect(contrast(theme.parts[colour], theme.room), colour).toBeGreaterThan(3);
    for (const ground of [theme.page, theme.room]) for (const word of [theme.ink, theme.soft]) expect(contrast(word, ground), word).toBeGreaterThan(4.5);
    expect(contrast(theme.number, theme.page)).toBeGreaterThan(4.5);
    // The letters on a full label
    expect(contrast(theme.room, theme.parts.result)).toBeGreaterThan(4.5);
  });
});

describe("text is only ever text", () => {
  const EVIL = `</text><script>alert(1)</script><image href="x" onerror='alert(2)'/>&amp;`;

  test("a name that holds web code shows up as plain letters", () => {
    const { plan, record } = exampleOf("circle", 3, 1);
    record.example = { things: [{ name: "A" }, { name: "B" }, { name: `<b>"C"</b>` }], lines: [] };
    const [part] = plan.parts;
    if (part) plan.parts = [{ ...part, id: "it-{name}" }];
    plan.say = { look: EVIL.slice(0, 80) };
    record.approach = `one" onload="alert(3)`;
    const text = file(pictureOf(plan, [record], 1), "light");
    expect(text).toContain("&lt;b&gt;&quot;C&quot;&lt;/b&gt;</text>");
    // Only our own elements, and only our own attributes
    expect(new Set([...text.matchAll(/<\/?([a-z]+)/gi)].map((match) => match[1]))).toEqual(new Set(["svg", "rect", "g", "circle", "text"]));
    const names = [...text.replaceAll(/"[^"]*"/g, '""').matchAll(/\s([a-z:-]+)=""/gi)].map((match) => match[1] ?? "");
    expect(names.length).toBeGreaterThan(100);
    expect(names.filter((name) => name.startsWith("on") || name === "href")).toEqual([]);
  });

  test("every sign with a meaning is written out, and signs that SVG doesn't allow are replaced", () => {
    expect(write({ ...el("text", { x: 1, "data-part": `"'<&>` }), text: `a\u0000b\uD800c<&>"'😀` })).toBe('<text x="1" data-part="&quot;&#39;&lt;&amp;&gt;">a\uFFFDb\uFFFDc&lt;&amp;&gt;&quot;&#39;😀</text>');
  });
});

describe("between two steps", () => {
  const only = (change: Partial<Shape>): El[] => {
    const picture: Picture = everyPart("phone", "small");
    const shape = picture.panels[0]?.shapes.find(({ id }) => id === "arrow-seen");
    if (!picture.panels[0] || shape?.type !== "line") throw new Error("There is no arrow.");
    const changed: Shape = Object.assign({}, shape, change);
    return all(draw({ ...picture, panels: [{ ...picture.panels[0], shapes: [changed], labels: [] }], names: [], sentences: [] }, "light"));
  };
  const head = (els: El[]) => Number(/translate\(([\d.]+)/.exec(String(els.find(({ tag }) => tag === "path")?.attrs.transform))?.[1]);

  test("an arrow travels along its path", () => {
    const [start, half, end] = [only({ along: 0 }), only({ along: 0.5 }), only({ along: 1 })];
    expect(start.some(({ tag }) => tag === "path" || tag === "line")).toBe(false);
    const line = everyPart("phone", "small").panels[0]?.shapes.find(({ id }) => id === "arrow-seen");
    if (line?.type !== "line") throw new Error("There is no arrow.");
    expect(head(half)).toBeCloseTo((line.x1 + line.x2) / 2, 1);
    expect(head(end)).toBeCloseTo(line.x2, 1);
  });

  test("a part fades", () => {
    const opacity = (fade: number) => only({ fade }).find(({ attrs }) => "data-part" in attrs)?.attrs.opacity;
    expect([opacity(0), opacity(0.5), opacity(1)]).toEqual([0, 0.5, undefined]);
  });
});

test("dots move, labels go with them, and a label counts up", () => {
  const plan: DrawingPlan = {
    version: 1,
    problem: "Where does it go?",
    shapes: "The dot is a robot, and the number is its battery.",
    parts: [{ id: "robot-{id}", for: "step.robots", type: "dot", x: "{x}", y: "{y}", label: "{battery}" }],
    layout: { type: "free", shared: true },
    looks: { move: [{ part: "robot-1", colour: "active", grow: true }], stop: [] },
    say: { move: "It moves.", stop: "It stops." },
    number: { from: "count", one: "move", many: "moves" },
  };
  const robots = (x: number, battery: number) => ({ robots: [{ id: 1, x, y: 0, battery }, { id: 2, x: 0, y: 10, battery: 5 }, { id: 3, x: 40, y: 20, battery: 5 }] });
  const record: StepRecord = {
    version: 1,
    approach: "robot",
    example: {},
    settings: {},
    steps: [
      { n: 1, kind: "move", facts: robots(0, 10), count: 1 },
      { n: 2, kind: "move", facts: robots(20, 11), count: 2 },
      { n: 3, kind: "stop", facts: {}, count: 2 },
    ],
    result: {},
  };
  const arranged = arrange(plan, [{ name: "Robot", record }], "phone");
  if (!arranged.ok) throw new Error(arranged.problems.join(" "));
  const seen = [1, 2, 3].map((n) => {
    const [panel] = arranged.at(n).panels;
    const dot = panel?.shapes.find(({ id }) => id === "robot-1");
    const label = panel?.labels.find(({ of }) => of === "robot-1");
    return { x: dot?.type === "dot" ? dot.x : 0, away: Math.abs((label?.x ?? 0) - (dot?.type === "dot" ? dot.x : 0)), text: label?.text, colour: dot?.colour, grown: dot?.grown };
  });
  expect(seen.map(({ text, colour, grown }) => [text, colour, grown])).toEqual([
    ["10", "active", true],
    ["11", "active", true],
    ["11", "seen", false],
  ]);
  expect((seen[1]?.x ?? 0) - (seen[0]?.x ?? 0)).toBeGreaterThan(100);
  for (const { away } of seen) expect(away).toBeLessThan(25);
});
