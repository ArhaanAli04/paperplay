import { describe, expect, it, vi } from "vitest";
import { MADE } from "../../tests/draw/made.ts";
import { exampleOf, knownConcept, LAYOUT_NAMES } from "../../tests/layouts/examples.ts";
import { draw } from "../draw/draw.ts";
import type { El } from "../draw/element.ts";
import { type ThemeName, THEMES } from "../draw/theme.ts";
import type { DrawingPlan } from "../formats/types.ts";
import { arrange, type Shown } from "../layout/arrange.ts";
import type { Label, Panel, Picture, Shape } from "../layout/shapes.ts";
import type { SizeName } from "../layout/sizes.ts";
import { type Maker, review } from "./review.ts";

type Visual = { plan: DrawingPlan; shown: Shown[] };
const CONCEPTS: Record<string, () => Visual> = { ...Object.fromEntries(["route", "next-word", "birds", "cache"].map((id) => [id, () => knownConcept(id)])), ...MADE };
const concept = (name: string): Visual => CONCEPTS[name]?.() ?? expect.fail(`There is no ${name}.`);

describe("good drawings", () => {
  it.each(Object.keys(CONCEPTS))("has nothing to say about %s, with one to four approaches, in both themes", (name) => {
    const { plan, shown } = concept(name);
    for (const count of [1, 2, 3, 4]) {
      const these = Array.from({ length: count }, (_, i) => shown[i % shown.length]).filter((one) => one !== undefined);
      const said = review(plan, these, undefined, count % 2 ? "dark" : "light");
      expect(said.mistakes).toEqual([]);
      // Every approach at every step, also while it waits for the others, and both sizes
      expect(said.compared).toBe(2 * count * Math.max(...these.map(({ record }) => record.steps.length)));
    }
  });

  it.each(LAYOUT_NAMES)("has nothing to say about random drawings in the layout %s", (layout) => {
    for (let seed = 1; seed <= 24; seed++) {
      const { plan, record } = exampleOf(layout, 1 + (seed % 12), seed);
      const shown = Array.from({ length: 1 + (seed % 4) }, (_, i) => ({ name: `Way ${i + 1}`, record }));
      // What the player refuses never gets here
      if ((["phone", "laptop"] as const).every((size) => arrange(plan, shown, size).ok)) expect(review(plan, shown).mistakes).toEqual([]);
    }
  });

  it("hands on what the player says if it can't draw a plan at all", () => {
    const { plan, shown } = concept("route");
    const parts = plan.parts.map((part) => Object.assign({}, part, part.label && { label: "a name that is far too long for any picture at all {name}" }));
    expect(review({ ...plan, parts }, shown).mistakes[0]).toMatch(/^On a phone: the label/);
  });
});

// ---------------------------------------------------------------- planted mistakes

interface Made {
  picture: Picture;
  drawing: El;
}

/** Spoils one picture: at one step and one size. Everything else is as the player made it. */
interface Planted {
  what: string;
  visual: string;
  size: SizeName;
  step: number;
  /** Changes the list of what to draw. The drawing is then made from it, so it has the same mistake. */
  list?: (picture: Picture, at: (step: number) => Picture) => void;
  /** Changes only what was drawn, and the list stays right. */
  drawn?: (drawing: El) => void;
  says: string;
}

const spoiled = ({ size, step, list, drawn }: Planted, done?: () => void): Maker => (plan: DrawingPlan, shown: Shown[], now: SizeName, theme: ThemeName) => {
  const arranged = arrange(plan, shown, now);
  if (!arranged.ok) return arranged;
  const at = (n: number): Made => {
    const picture = structuredClone(arranged.at(n));
    const planted = now === size && n === step;
    if (planted) list?.(picture, arranged.at);
    const drawing = structuredClone(draw(picture, theme));
    if (planted) {
      drawn?.(drawing);
      done?.();
    }
    return { picture, drawing };
  };
  return { ok: true, steps: arranged.steps, at };
};

const there = <T>(one: T | undefined): T => one ?? expect.fail("This isn't in the picture, so nothing was planted.");
const panel = (picture: Picture, i = 0): Panel => there(picture.panels[i]);
const shape = (picture: Picture, id: string, i = 0): Shape => there(panel(picture, i).shapes.find((one) => one.id === id));
const label = (picture: Picture, of: string, i = 0): Label => there(panel(picture, i).labels.find((one) => one.of === of));
const drawnIn = (drawing: El, i = 0): El => there(drawing.children.filter(({ tag }) => tag === "g")[i]);
const part = (drawing: El, id: string): El => there(drawnIn(drawing).children.find(({ attrs }) => attrs["data-part"] === id));
/** Changes some of a part's numbers by so much. */
const nudge = (one: object, by: Record<string, number>) => {
  for (const [name, more] of Object.entries(by)) Reflect.set(one, name, num(one, name) + more);
};
const num = (one: object, name: string): number => {
  const value: unknown = Reflect.get(one, name);
  return typeof value === "number" ? value : expect.fail(`It has no ${name}.`);
};
const without = <T>(all: T[], gone: (one: T) => boolean): T[] => all.filter((one) => !gone(one));

const PLANTED: Planted[] = [
  // Numbers, names and sentences
  { what: "a changed number under a picture", visual: "route", size: "phone", step: 4, list: ({ numbers }) => Object.assign(there(numbers[0]), { text: "5 places checked" }), says: 'On a phone, step 4 of “Dijkstra”: its number says "5 places checked", and it has to be "4 places checked".' },
  { what: "the numbers of two approaches in each other's place", visual: "next-word", size: "laptop", step: 4, list: ({ numbers: [a, b] }) => ([there(a).text, there(b).text] = [there(b).text, there(a).text]), says: 'On a laptop, step 4 of “Top-k”: its number says "4 words kept", and it has to be "3 words kept".' },
  { what: "a changed number on a part", visual: "sorting", size: "phone", step: 6, list: (picture) => Object.assign(label(picture, "bar-20"), { text: "26" }), says: 'step 6 of “Swap neighbours”: "bar-20" says "26", and the record says "20".' },
  { what: "the sentence of another step", visual: "route", size: "laptop", step: 7, list: (picture, at) => (picture.sentences = at(8).sentences), says: "step 7 of “Dijkstra”: its sentence says" },
  { what: "a missing name", visual: "route", size: "phone", step: 2, list: (picture) => (panel(picture).labels = without(panel(picture).labels, ({ of }) => of === "place-F")), says: 'the name "F" of "place-F" is missing.' },
  { what: "two headings in each other's place", visual: "route", size: "laptop", step: 1, list: ({ names }) => ([there(names[0]).text, there(names[1]).text] = [there(names[1]).text, there(names[0]).text]), says: 'step 1 of “Dijkstra”: its heading says "A*", and it has to be "Dijkstra".' },
  { what: "another number for those who listen", visual: "route", size: "phone", step: 5, list: (picture) => (panel(picture).spoken = "Dijkstra: 6 places checked. Checks B."), says: "what people hear is" },
  // Parts
  { what: "a part that isn't there", visual: "route", size: "laptop", step: 9, list: (picture) => (panel(picture, 1).shapes = without(panel(picture, 1).shapes, ({ id }) => id === "road-A-D")), says: 'step 9 of “A*”: "road-A-D" is missing.' },
  { what: "a part that the record doesn't have yet", visual: "memory", size: "phone", step: 1, list: (picture, at) => panel(picture).shapes.push(structuredClone(shape(at(2), "page-2"))), says: '"page-2" is there, and the record doesn\'t have it at this step.' },
  { what: "the colour of another meaning", visual: "route", size: "phone", step: 6, list: (picture) => Object.assign(shape(picture, "place-N"), { colour: "result" }), says: '"place-N" is drawn as "result", and it has to be "waiting".' },
  { what: "a thin line where a thick one belongs", visual: "route", size: "phone", step: 10, list: (picture) => Object.assign(there(panel(picture).shapes.find((one) => one.type === "line" && one.grown)), { grown: false }), says: "has to be bigger" },
  { what: "a dot where an arrow belongs", visual: "birds", size: "laptop", step: 3, list: (picture) => Object.assign(shape(picture, "bird-5"), { type: "dot" }), says: '"bird-5" is a dot, and the plan says arrow.' },
  // Places and moves
  { what: "a late move: one bird is where it was before", visual: "birds", size: "phone", step: 20, list: (picture, at) => Object.assign(shape(picture, "bird-7"), structuredClone(shape(at(17), "bird-7"))), says: "pixels away from where the record puts it" },
  { what: "a whole picture that is one step late", visual: "sorting", size: "laptop", step: 9, list: (picture, at) => (picture.panels[0] = structuredClone(panel(at(8)))), says: "step 9 of “Swap neighbours”: it shows step 8" },
  { what: "a place a little beside its own", visual: "route", size: "laptop", step: 5, list: (picture) => nudge(shape(picture, "place-M"), { x: 6 }), says: '"place-M" is 6 pixels away from where the record puts it.' },
  { what: "a bird that looks the wrong way", visual: "birds", size: "phone", step: 12, list: (picture) => nudge(shape(picture, "bird-3"), { angle: 90 }), says: '"bird-3" points to' },
  { what: "a bar that is too long", visual: "next-word", size: "phone", step: 1, list: (picture) => nudge(shape(picture, "word-bed"), { width: 5 }), says: 'the bar "word-bed" is 39 pixels long, and for 0.11 it has to be 34.' },
  { what: "two bars that have changed places too early", visual: "sorting", size: "phone", step: 1, list: (picture) => {
    const [a, b] = [shape(picture, "bar-50"), shape(picture, "bar-20")];
    const apart = num(b, "x") - num(a, "x");
    nudge(a, { x: apart });
    nudge(b, { x: -apart });
  }, says: "has to come after" },
  { what: "a line to the wrong place", visual: "route", size: "phone", step: 3, list: (picture) => {
    const other = shape(picture, "place-N");
    Object.assign(shape(picture, "road-A-B"), { x2: num(other, "x"), y2: num(other, "y") });
  }, says: '"road-A-B" doesn\'t lead from "place-A" to "place-B".' },
  { what: "a computer that has left the ring", visual: "leader", size: "laptop", step: 30, list: (picture) => nudge(shape(picture, "computer-4"), { y: -15 }), says: '"computer-4" isn\'t where it is at the other steps' },
  { what: "a page outside of its box", visual: "memory", size: "laptop", step: 5, list: (picture) => nudge(there(panel(picture).shapes.find(({ id }) => id.startsWith("page-"))), { x: 45 }), says: "isn't inside of" },
  // Room
  { what: "a name on a line", visual: "route", size: "phone", step: 8, list: (picture) => {
    const [name, line] = [label(picture, "place-A"), shape(picture, "road-A-D")];
    [name.x, name.y] = [(num(line, "x1") + num(line, "x2") - name.width) / 2, (num(line, "y1") + num(line, "y2")) / 2 + 4];
  }, says: 'the name "A" lies on the line "road-A-D".' },
  { what: "a name on another name", visual: "route", size: "laptop", step: 2, list: (picture) => {
    const [name, other] = [label(picture, "place-F"), label(picture, "place-M")];
    [name.x, name.y] = [other.x + 2, other.y + 2];
  }, says: 'the names "F" and "M" lie on each other.' },
  { what: "a name that is cut off at the edge", visual: "route", size: "phone", step: 2, list: (picture) => void (label(picture, "place-M").x = -3), says: 'the name "M" leaves the picture.' },
  { what: "a text that goes over the edge of the phone", visual: "route", size: "phone", step: 10, list: ({ width, sentences }) => void (there(sentences[1]).x = width - 20), says: "is cut off at the edge" },
  { what: "a number that lies on its picture", visual: "next-word", size: "phone", step: 2, list: ({ numbers }) => void (there(numbers[0]).y -= 30), says: "lie on each other" },
  { what: "pictures that jump", visual: "cache", size: "laptop", step: 6, list: (picture) => void (panel(picture, 0).y += 3), says: "the pictures don't stay where they were at the first step" },
  // Only in the drawing, while the list is right
  { what: "a part that wasn't drawn", visual: "route", size: "phone", step: 4, drawn: (drawing) => void (part(drawing, "place-N").children = []), says: '"place-N" isn\'t drawn.' },
  { what: "a part that nobody can see", visual: "sorting", size: "laptop", step: 4, drawn: (drawing) => void (part(drawing, "bar-20").attrs.opacity = 0.05), says: '"bar-20" is so faint that nobody sees it.' },
  { what: "a part in the paint of another meaning", visual: "route", size: "laptop", step: 1, drawn: (drawing) => {
    for (const { attrs } of part(drawing, "place-N").children) for (const name of ["fill", "stroke"]) if (attrs[name] !== undefined) attrs[name] = THEMES.dark.parts.result;
  }, says: '"place-N" isn\'t painted in the colour of "waiting".' },
  { what: "a part that isn't crossed out", visual: "leader", size: "phone", step: 20, drawn: (drawing) => void there(drawnIn(drawing, 1).children.find(({ attrs }) => attrs["data-type"] === "dot" && attrs["data-colour"] === "rejected")).children.pop(), says: 'means "rejected", and it looks like something that means "waiting".' },
  { what: "a part that is drawn somewhere else", visual: "search", size: "phone", step: 2, drawn: (drawing) => {
    for (const { attrs } of part(drawing, "field-5").children) for (const name of ["x", "x1", "x2"]) if (attrs[name] !== undefined) attrs[name] = Number(attrs[name]) + 9;
  }, says: '"field-5" is drawn at another place, or in another size.' },
  { what: "a page that is hidden behind its box", visual: "memory", size: "phone", step: 4, drawn: (drawing) => {
    const all = drawnIn(drawing).children;
    const [box, last] = [part(drawing, "slot-1"), all.findLastIndex(({ attrs }) => attrs["data-part"] !== undefined)];
    all.splice(last, 0, ...all.splice(all.indexOf(box), 1));
  }, says: 'is hidden behind "slot-1".' },
  { what: "something large over everything", visual: "birds", size: "laptop", step: 2, drawn: (drawing) => void drawnIn(drawing).children.push({ tag: "rect", attrs: { x: 0, y: 0, width: 400, height: 400, fill: "#fff" }, children: [] }), says: "there is something in the drawing that isn't in the list" },
  { what: "a text in the colour of the page", visual: "route", size: "phone", step: 6, drawn: (drawing) => void (there(drawing.children.find(({ text }) => text === "6 places checked")).attrs.fill = THEMES.dark.page), says: 'the text "6 places checked" can\'t be seen.' },
];

describe("planted mistakes", () => {
  it("are as many as were promised, and all different", () => {
    expect(new Set(PLANTED.map(({ what }) => what)).size).toBe(35);
  });

  it.each(PLANTED)("finds $what", (planted) => {
    const { plan, shown } = concept(planted.visual);
    const done = vi.fn<() => void>();
    const { mistakes } = review(plan, shown, spoiled(planted, done));
    expect(done).toHaveBeenCalled();
    expect(mistakes.join("\n")).toContain(planted.says);
    // It names the size and the step, and has nothing to say about the other size or another step
    const where = new RegExp(`^On a ${planted.size}, step ${planted.step}( of “.+”)?: .+\\.$`);
    for (const mistake of mistakes) expect(mistake).toMatch(where);
    // One mistake is no flood of complaints
    expect(mistakes.length).toBeLessThanOrEqual(21);
  });

  it("says it once if the same mistake is there at many steps, and how many", () => {
    const { plan, shown } = concept("route");
    const maker: Maker = (...wanted) => {
      const made = spoiled({ what: "", visual: "", size: "phone", step: 0, says: "" })(...wanted);
      if (!made.ok || wanted[2] === "laptop") return made;
      const at = (n: number) => {
        const { picture } = made.at(n);
        if (n >= 3 && n <= 6) Object.assign(shape(picture, "place-N"), { colour: "result" });
        return { picture, drawing: draw(picture, wanted[3]) };
      };
      return { ...made, at };
    };
    expect(review(plan, shown, maker).mistakes).toEqual(['On a phone, step 3 of “Dijkstra”: "place-N" is drawn as "result", and it has to be "waiting", and at 3 more steps.']);
  });

  it("finds steps that nobody gets to see", () => {
    const { plan, shown } = concept("route");
    const maker: Maker = (...wanted) => {
      const made = spoiled({ what: "", visual: "", size: "phone", step: 0, says: "" })(...wanted);
      return made.ok ? { ...made, steps: made.steps - 1 } : made;
    };
    const steps = Math.max(...shown.map(({ record }) => record.steps.length));
    expect(review(plan, shown, maker).mistakes).toEqual(["phone", "laptop"].map((size) => `On a ${size}: there are ${steps - 1} steps to see, and the record has ${steps}.`));
  });

  it("stops after 20 mistakes, and says how many more there are", () => {
    const { plan, shown } = concept("birds");
    const everything: Planted = { what: "", visual: "birds", size: "phone", step: 3, says: "", list: (picture) => panel(picture).shapes.forEach((one) => Object.assign(one, { colour: "rejected" })) };
    const { mistakes } = review(plan, shown, spoiled(everything));
    expect(mistakes).toHaveLength(21);
    expect(mistakes[20]).toBe("And 4 more.");
  });
});
