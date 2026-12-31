import { describe, expect, test } from "vitest";
import { flock } from "../../tests/draw/flock.ts";
import { MADE, type Made } from "../../tests/draw/made.ts";
import { exampleOf, knownConcept } from "../../tests/layouts/examples.ts";
import { draw, drawStep } from "../draw/draw.ts";
import { write } from "../draw/element.ts";
import { arrange, type Shown } from "../layout/arrange.ts";
import type { Panel, Picture, Shape } from "../layout/shapes.ts";
import { between } from "./between.ts";
import { Clock } from "./clock.ts";
import { filmOf } from "./film.ts";

const ALL: Record<string, () => Made> = { ...Object.fromEntries(["route", "next-word", "birds"].map((id) => [id, () => knownConcept(id)])), ...MADE };

function arranged({ plan, shown }: Pick<Made, "plan" | "shown">, size: "phone" | "laptop" = "phone") {
  const found = arrange(plan, shown, size);
  if (!found.ok) throw new Error(found.problems.join(" "));
  return found;
}

const panelOf = (picture: Picture, i = 0): Panel => {
  const panel = picture.panels[i];
  if (!panel) throw new Error("There is no such picture.");
  return panel;
};
const every = (picture: Picture, id: string, i = 0) => panelOf(picture, i).shapes.filter((shape) => shape.id === id);

describe("the same moment is the same picture", () => {
  test.each(Object.entries(ALL))("%s: played, stepped to and jumped to", (_, make) => {
    const made = make();
    const [film, straight] = [filmOf(arranged(made)), arranged(made)];
    const clock = new Clock(film);
    clock.play();
    const seen: string[] = [];
    // One picture for every sixtieth of a second, as on a screen
    while (clock.playing) {
      clock.tick(16.7);
      film.at(clock.moment);
      if (clock.step > seen.length + 1) seen.push(write(draw(film.at(clock.step - 1), "light")));
    }
    expect(clock.moment).toBe(film.steps);
    seen.push(write(draw(film.at(clock.moment), "light")));
    expect(seen).toHaveLength(film.steps);
    for (const [i, picture] of seen.entries()) expect(picture === write(draw(straight.at(i + 1), "light")), `step ${i + 1}`).toBe(true);
  });

  test("step 40, after a jump and after playing, is what the drawing says about step 40", () => {
    const { plan, shown } = knownConcept("birds");
    const film = filmOf(arranged({ plan, shown }));
    const clock = new Clock(film);
    clock.play();
    while (clock.moment < 39.5) clock.tick(16.7);
    clock.pause();
    while (clock.running) clock.tick(16.7);
    expect(clock.moment).toBe(40);
    const played = write(draw(film.at(clock.moment), "light"));
    clock.go(3);
    clock.go(40);
    expect(write(draw(film.at(clock.moment), "light"))).toBe(played);
    const drawn = drawStep(plan, shown, 40, "phone", "light");
    expect(drawn.ok && write(drawn.picture)).toBe(played);
  });
});

describe("all pictures stay in step", () => {
  test("four of them, and one that has finished stays on its result", () => {
    const { plan, shown } = MADE.sorting?.() ?? knownConcept("route");
    const four: Shown[] = [...shown, ...shown].map((one, i) => ({ name: `${one.name} ${i}`, record: { ...one.record, approach: `${one.record.approach}-${i}`, steps: one.record.steps.slice(0, one.record.steps.length - (i === 3 ? 5 : 0)) } }));
    const film = filmOf(arranged({ plan, shown: four }));
    const ends = four.map(({ record }) => record.steps.length);
    expect(new Set(ends).size).toBeGreaterThan(2);
    for (let i = 20; i <= film.steps * 20; i++) {
      const moment = i / 20;
      const picture = film.at(moment);
      expect(picture.panels.map(({ n }) => n)).toEqual(ends.map((end) => Math.min(end, Math.ceil(moment))));
    }
    const last = Math.min(...ends);
    const i = ends.indexOf(last);
    expect(panelOf(film.at(last + 0.4), i)).toEqual(panelOf(film.at(last), i));
  });
});

describe("between two steps", () => {
  const moments = [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95];

  test.each(Object.entries(ALL))("%s: nothing leaves the picture, and no words are made up", (_, make) => {
    for (const size of ["phone", "laptop"] as const) {
      const picture = arranged(make(), size);
      for (let n = 1; n < Math.min(picture.steps, 20); n++) {
        const [before, after] = [picture.at(n), picture.at(n + 1)];
        const at = between(before, after);
        const known = new Set([before, after].flatMap((one) => one.panels.flatMap(({ labels }) => labels.map(({ text }) => text))));
        for (const t of moments) {
          const now = at(t);
          expect([now.numbers, now.sentences, now.names, now.lines]).toEqual([after.numbers, after.sentences, after.names, after.lines]);
          for (const { width, height, shapes, labels } of now.panels) {
            for (const shape of shapes) {
              const [xs, ys] = shape.type === "line" ? [[shape.x1, shape.x2], [shape.y1, shape.y2]] : "r" in shape ? [[shape.x], [shape.y]] : [[shape.x, shape.x + shape.width], [shape.y, shape.y + shape.height]];
              expect(Math.min(...xs, ...ys)).toBeGreaterThanOrEqual(0);
              expect(Math.max(...xs)).toBeLessThanOrEqual(width);
              expect(Math.max(...ys)).toBeLessThanOrEqual(height);
            }
            for (const label of labels) expect(known.has(label.text), label.text).toBe(true);
          }
        }
      }
    }
  });

  test("bars that change places slide past each other", () => {
    const picture = arranged(MADE.sorting?.() ?? knownConcept("route"));
    // 70 and 10 change places at step 3
    const place = (shape: Shape | undefined) => (shape && "x" in shape ? shape.x : NaN);
    const [before, after] = [picture.at(2), picture.at(3)];
    const at = between(before, after);
    const xs = (id: string) => [0, 0.25, 0.5, 0.75, 1].map((t) => place(every(at(t), id).at(-1)));
    const [large, small] = [xs("bar-70"), xs("bar-10")];
    expect(large).toEqual(large.toSorted((a, b) => a - b));
    expect(small).toEqual(small.toSorted((a, b) => b - a));
    expect(large[0]).toBeLessThan(small[0] ?? 0);
    expect(large[4]).toBeGreaterThan(small[4] ?? 0);
    expect(large[2]).toBeCloseTo(small[2] ?? 0, 1);
  });

  test("a part never looks half gone while its meaning changes", () => {
    const picture = arranged(knownConcept("route"));
    const at = between(picture.at(1), picture.at(2));
    for (let t = 0; t <= 1; t += 0.02) {
      for (const id of new Set(panelOf(at(t)).shapes.map((shape) => shape.id))) {
        expect(Math.max(...every(at(t), id).map(({ fade = 1 }) => fade)), `${id} at ${t}`).toBeGreaterThan(0.99);
      }
    }
  });

  test("a page that leaves is gone before the next one takes its place", () => {
    const picture = arranged(MADE.memory?.() ?? knownConcept("route"));
    // At step 4, page 4 takes the place of page 1
    const at = between(picture.at(3), picture.at(4));
    const fades = (t: number) => ["page-1", "page-4"].map((id) => every(at(t), id)[0]?.fade ?? 0);
    expect(fades(0.25)).toEqual([0.5, 0]);
    expect(fades(0.5)).toEqual([0, 0]);
    expect(fades(0.75)).toEqual([0, 0.5]);
  });

  test("an arrow turns the shorter way, and doesn't fly through the picture when it comes back on the other side", () => {
    const { plan, record } = exampleOf("free", 6, 1);
    const base = panelOf(arranged({ plan, shown: [{ name: "A", record }] }).at(1));
    const arrow = (x: number, angle: number): Shape => ({ id: "a", type: "pointer", x, y: 100, r: 7, angle, colour: "active", grown: false, values: {} });
    const picture = (n: number, shape: Shape): Picture => ({ stroke: 1, width: base.width, height: base.height, lines: [], names: [], numbers: [], sentences: [], panels: [{ ...base, n, shapes: [shape], labels: [] }] });
    const angle = (a: number, b: number) => {
      const [shape] = panelOf(between(picture(1, arrow(50, a)), picture(2, arrow(60, b)))(0.5)).shapes;
      return shape?.type === "pointer" ? shape.angle : NaN;
    };
    expect([angle(10, 50), angle(-170, 170), angle(170, -170), angle(-90, 0)]).toEqual([30, -180, 180, -45]);
    const jumps = between(picture(1, arrow(10, 180)), picture(2, arrow(base.width - 10, 180)));
    for (const t of moments) expect(panelOf(jumps(t)).shapes.map((shape) => ("x" in shape ? shape.x : 0))).toEqual([10, base.width - 10]);
  });
});

describe("how fast it goes", () => {
  test("a flock flies without stops, and everything else has time to be read", () => {
    for (const [id, make] of Object.entries(ALL)) {
      const film = filmOf(arranged(make()));
      expect(film.moves, id).toBe(id === "birds" ? 1 : film.moves);
      if (id !== "birds") expect(film.step * (1 - film.moves), id).toBeGreaterThan(300);
      expect(film.step * film.steps, id).toBeLessThanOrEqual(61_000);
    }
  });

  test("300 birds are ready quickly", () => {
    const { plan, shown } = flock(knownConcept("birds").plan, 150, 12);
    const film = filmOf(arranged({ plan, shown }));
    expect(film.at(1.5).panels.reduce((sum, { shapes }) => sum + shapes.length, 0)).toBeGreaterThanOrEqual(300);
  });

  test("with less motion, a step is there at once", () => {
    const made = knownConcept("route");
    const film = filmOf(arranged(made), true);
    for (const moment of [2.01, 2.5, 2.99, 3]) expect(film.at(moment)).toEqual(arranged(made).at(3));
  });
});
