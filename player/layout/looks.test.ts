import { describe, expect, test } from "vitest";
import type { DrawingPlan, StepRecord } from "../formats/types.ts";
import { arrange } from "./arrange.ts";

type Colour = "waiting" | "active" | "seen" | "result" | "rejected";

/** What part "a" looks like after each step, when each step gives it the colour named here. */
function history(colours: (Colour | "nothing" | "gone")[]): (string | undefined)[] {
  const list = (gone: boolean) => (gone ? [{ id: "b" }] : [{ id: "a" }, { id: "b" }]);
  const kinds = [...new Set(colours)];
  const plan: DrawingPlan = {
    version: 1,
    problem: "What does it look like?",
    shapes: "Two dots.",
    parts: [{ id: "dot-{id}", for: "step.list", type: "dot" }],
    layout: { type: "row", shared: true },
    looks: Object.fromEntries(kinds.map((kind) => [kind, kind === "nothing" || kind === "gone" ? [] : [{ part: "dot-a", colour: kind, grow: kind === "result" }]])),
    say: Object.fromEntries(kinds.map((kind) => [kind, "A step."])),
    number: { from: "count", one: "step", many: "steps" },
  };
  const steps = colours.map((kind, i) => ({ n: i + 1, kind, facts: { list: list(kind === "gone") }, count: i + 1 }));
  const record: StepRecord = { version: 1, approach: "one", example: {}, settings: {}, steps, result: {} };
  const arranged = arrange(plan, [{ name: "One", record }], "phone");
  if (!arranged.ok) throw new Error(arranged.problems.join(" "));
  return colours.map((_, i) => {
    const shape = arranged.at(i + 1).panels[0]?.shapes.find(({ id }) => id === "dot-a");
    return shape && `${shape.colour}${shape.grown ? " and grown" : ""}`;
  });
}

describe("active lasts for one step", () => {
  test("then a part has been seen", () => {
    expect(history(["nothing", "active", "nothing", "nothing"])).toEqual(["waiting", "active", "seen", "seen"]);
  });

  test("a rejected part that is used again goes back to rejected", () => {
    expect(history(["rejected", "active", "nothing", "active", "active", "nothing"])).toEqual(["rejected", "active", "rejected", "active", "active", "rejected"]);
  });

  test("a result that is used again goes back to being the result, as large as before", () => {
    expect(history(["result", "active", "nothing"])).toEqual(["result and grown", "active", "result and grown"]);
  });

  test("a later step can still change its mind", () => {
    expect(history(["rejected", "active", "result", "nothing"])).toEqual(["rejected", "active", "result and grown", "result and grown"]);
    expect(history(["rejected", "waiting", "active", "nothing"])).toEqual(["rejected", "waiting", "active", "seen"]);
  });
});

test("a part that has left the picture starts again when it comes back", () => {
  expect(history(["rejected", "gone", "nothing"])).toEqual(["rejected", undefined, "waiting"]);
});
