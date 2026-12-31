import { expect, test } from "vitest";
import { MADE } from "../../tests/draw/made.ts";
import { knownConcept } from "../../tests/layouts/examples.ts";
import { type El, write } from "../draw/element.ts";
import { draw, drawPanel } from "../draw/draw.ts";
import { arrange, linesAbout } from "./arrange.ts";
import { cutOf } from "./cut.ts";

const CONCEPTS = { ...MADE, route: () => knownConcept("route"), birds: () => knownConcept("birds"), "next-word": () => knownConcept("next-word") };
const arrangedOf = (name: keyof typeof CONCEPTS, size: "phone" | "laptop") => {
  const { plan, shown } = CONCEPTS[name]();
  const arranged = arrange(plan, shown, size);
  if (!arranged.ok) throw new Error(arranged.problems.join(" "));
  return { plan, shown, arranged };
};

test.each(["memory", "search", "sorting", "words", "leader", "route", "birds", "next-word"] as const)("%s: every part of every step is within what's shown, and it's smaller than the room", (name) => {
  for (const size of ["phone", "laptop"] as const) {
    const { arranged } = arrangedOf(name, size);
    const { x, y, width, height } = cutOf(arranged);
    const [room] = arranged.at(1).panels;
    expect(height).toBeLessThanOrEqual((room?.height ?? 0) + 14);
    for (let n = 1; n <= arranged.steps; n++) {
      for (const { shapes, labels } of arranged.at(n).panels) {
        for (const shape of shapes) {
          const [left, top, right, bottom] =
            shape.type === "line"
              ? [Math.min(shape.x1, shape.x2), Math.min(shape.y1, shape.y2), Math.max(shape.x1, shape.x2), Math.max(shape.y1, shape.y2)]
              : "r" in shape
                ? [shape.x - shape.r, shape.y - shape.r, shape.x + shape.r, shape.y + shape.r]
                : [shape.x, shape.y, shape.x + shape.width, shape.y + shape.height];
          expect(left, shape.id).toBeGreaterThanOrEqual(x);
          expect(top, shape.id).toBeGreaterThanOrEqual(y);
          expect(right, shape.id).toBeLessThanOrEqual(x + width);
          expect(bottom, shape.id).toBeLessThanOrEqual(y + height);
        }
        for (const label of labels) {
          expect(label.x, label.text).toBeGreaterThanOrEqual(x);
          expect(label.x + label.width, label.text).toBeLessThanOrEqual(x + width);
        }
      }
    }
  }
});

test("an approach alone has the same parts at the same places as in the whole picture", () => {
  const { arranged } = arrangedOf("route", "phone");
  const picture = arranged.at(5);
  const parts = (one: El): string[] => [...("data-part" in one.attrs || "data-label" in one.attrs ? [write(one)] : []), ...one.children.flatMap(parts)];
  const whole = draw(picture, "dark").children.filter(({ attrs }) => attrs["data-approach"] !== undefined);
  for (const [i, panel] of whole.entries()) expect(parts(drawPanel(picture, i, cutOf(arranged), "dark"))).toEqual(parts(panel));
  expect(whole).toHaveLength(2);
});

test("the lines about a visual are filled in", () => {
  const { plan, shown } = CONCEPTS.route();
  const { problem, shapes } = linesAbout(plan, shown[0]?.record.example);
  expect(problem).toBe("Find the shortest way from K to L.");
  expect(shapes).not.toMatch(/[{}]/);
});
