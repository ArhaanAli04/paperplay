import { describe, expect, it } from "vitest";
import { MADE } from "../../tests/draw/made.ts";
import { knownConcept } from "../../tests/layouts/examples.ts";
import { problems } from "./try.ts";

const known = (id: string) => {
  const { plan, shown } = knownConcept(id);
  return { plan, approaches: shown };
};

const route = known("route");

describe("trying a plan", () => {
  it.each(["route", "next-word", "birds", "cache"])("has nothing to say about the one for %s that a person wrote", (concept) => {
    expect(problems(known(concept))).toEqual([]);
  });

  it.each(Object.entries(MADE))("has nothing to say about %s", (_, make) => {
    const { plan, shown } = make();
    expect(problems({ plan, approaches: shown })).toEqual([]);
  });

  it("names what doesn't fit on both sizes at once", () => {
    const label = "a name that is far too long for any picture at all, also for the one on a laptop {name}";
    const parts = route.plan.parts.map((part) => Object.assign({}, part, part.label && { label }));
    const said = problems({ ...route, plan: { ...route.plan, parts } });
    expect(said).toHaveLength(2);
    expect(said[0]).toMatch(/^On a phone: the label/);
    expect(said[1]).toMatch(/^On a laptop: the label/);
  });

  it("names a kind of step that nobody would see, although something else fades at that moment", () => {
    const plan = { ...route.plan, looks: { ...route.plan.looks, finish: [] } };
    expect(problems({ ...route, plan })).toEqual(['Nothing in the picture changes in a "finish" step, so nobody can see that it happened.']);
  });

  it("counts a part that moves as a change, also without a colour", () => {
    const birds = known("birds");
    const plan = { ...birds.plan, looks: { move: [], finish: [] } };
    expect(problems({ ...birds, plan })).toEqual([expect.stringContaining('"finish"')]);
  });
});
