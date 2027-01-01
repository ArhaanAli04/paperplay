import { expect, test } from "vitest";
import { chance } from "../look/dust.ts";
import { formOf, laid, pile } from "./forms.ts";
import type { Approach, Run } from "./server.ts";
import { leftOut, stepsDone, tryOf, wordsFor } from "./words.ts";

const run = (more: Partial<Run>): Run => ({ id: "1", concept: "Shortest route", stage: "finding", agent: "finder", reason: "", number: 2, unit: "papers", says: "Brings two.", approaches: [], visual: null, ...more });
const approach = (more: Partial<Approach>): Approach => ({ name: "A*", code: "", attempt: 1, state: "waiting", tested: 0, dropped: "", ...more });
const two = [approach({}), approach({ name: "Dijkstra" })];

test("every state has a name and a sentence", () => {
  const say = (...of: Parameters<typeof wordsFor>) => {
    const { title, number, unit, line, tone } = wordsFor(...of);
    return [title, number, unit, line, tone];
  };
  expect(say({}, true, 0)).toEqual(["Starting", undefined, undefined, "", "search"]);
  expect(say({ run: run({}) }, true, 0)).toEqual(["Finder", 2, "papers", "Brings two.", "search"]);
  expect(say({ run: run({ number: null }) }, true, 0)).toEqual(["Finder", undefined, undefined, "", "search"]);
  expect(say({ run: run({ stage: "waiting_for_you", agent: null }) }, true, 0)[0]).toBe("Your check");
  expect(say({ away: {} }, true, 12)).toEqual(["Waking up", 12, "seconds", "About a minute.", "search"]);
  expect(say({ away: { says: "The database doesn't answer." } }, true, 1)).toEqual(["Waking up", 1, "second", "The database doesn't answer.", "search"]);
  expect(say({ run: run({}), away: {} }, false, 12)[0]).toBe("No internet");
  expect(say({ run: run({ stage: "ready", agent: null, approaches: two }) }, true, 0)).toEqual(["Done", 2, "approaches", "Now watch how they work.", "found"]);
  // Also if the internet is gone by then
  expect(say({ run: run({ stage: "stopped", agent: null, reason: "You cancelled it." }), away: {} }, false, 9)).toEqual(["Stopped", undefined, undefined, "You cancelled it.", "low"]);
  expect(say({ problem: "There's no such run." }, true, 0)[3]).toBe("There's no such run.");
});

test("under each approach stands its try, and whoever is out is mentioned with the reason", () => {
  const say = (state: Approach["state"], attempt = 1) => tryOf(approach({ state, attempt }));
  expect([say("waiting"), say("writing"), say("writing", 2), say("written", 2), say("testing", 3)]).toEqual(["", "First try", "Second try", "Second try", "Third try"]);
  expect([say("failed"), say("passed"), say("passed", 3), say("dropped", 3)]).toEqual(["First try was wrong", "Right", "Right on the third try", "Out"]);
  const left = run({ stage: "ready", agent: null, approaches: [approach({ state: "dropped", dropped: "It was wrong three times in a row." }), approach({ name: "Dijkstra", state: "passed" })] });
  expect(leftOut(left)).toBe("A* is out. It was wrong three times in a row.");
  expect(leftOut(run({ approaches: two }))).toBe("");
  expect(wordsFor({ run: left }, true, 0)).toEqual({ title: "Done", number: 1, unit: "approach", line: leftOut(left), tone: "found" });
});

test("the six are counted in their order", () => {
  expect(stepsDone(undefined)).toBe(0);
  expect(stepsDone(run({ agent: "reviewer", stage: "reviewing" }))).toBe(5);
  expect(stepsDone(run({ agent: null, stage: "waiting_for_you" }))).toBe(2);
  expect(stepsDone(run({ agent: null, stage: "ready" }))).toBe(6);
});

test("papers and tests stay inside the room and don't touch each other, whatever their number", () => {
  const rooms = [{ x: 20, y: 70, width: 350, height: 480 }, { x: 560, y: 90, width: 750, height: 560 }, { x: 0, y: 60, width: 320, height: 200 }];
  for (const room of rooms) {
    for (const many of [1, 2, 3, 5, 8, 12, 128]) {
      const places = laid(many, room);
      expect(places).toHaveLength(Math.min(12, many));
      for (const [i, one] of places.entries()) {
        expect(one.x).toBeGreaterThanOrEqual(room.x - 0.01);
        expect(one.x + one.width).toBeLessThanOrEqual(room.x + room.width + 0.01);
        expect(one.y).toBeGreaterThanOrEqual(room.y - 0.01);
        expect(one.y + one.height).toBeLessThanOrEqual(room.y + room.height + 0.01);
        for (const other of places.slice(i + 1)) expect(one.x + one.width <= other.x || other.x + other.width <= one.x || one.y + one.height <= other.y || other.y + other.height <= one.y).toBe(true);
      }
      const dust = pile(many, room, 130, "testing");
      for (let i = 0; i < 130; i++) {
        const { x, y, a } = dust(i, 9);
        if (i < Math.min(many, 100)) expect(a).toBe(1);
        if (a) expect(x > room.x && x < room.x + room.width && y > room.y && y < room.y + room.height).toBe(true);
      }
    }
  }
});

test("what was tested already stays where it is when more comes", () => {
  const room = { x: 20, y: 70, width: 160, height: 300 };
  const [few, more] = [pile(40, room, 130, "testing"), pile(90, room, 130, "testing", 40)];
  for (let i = 0; i < 40; i++) expect(more(i, 0)).toEqual(few(i, 9));
  // And the new ones light up one after the other
  expect([more(41, 0).ink, more(41, 9).ink]).not.toEqual([more(41, 9).ink, more(41, 9).ink]);
});

test("every stage has a form, and no grain gets lost", () => {
  const room = { x: 20, y: 70, width: 350, height: 480 };
  const cells = [{ ...room, width: 160 }, { ...room, x: 210, width: 160 }];
  const code = "function search(town) {\n  return town;\n}";
  const good = (of: Run, what: string) => {
    const { form } = formOf(of, room, cells, of);
    for (const time of [0, 0.5, 3, 40]) for (let i = 0; i < 520; i += 7) expect(Object.values(form(i, time)).every((value) => !Number.isNaN(value)), what).toBe(true);
  };
  for (const stage of ["finding", "deciding", "waiting_for_you", "drawing", "reviewing", "ready", "stopped"] as const) for (const number of [null, 0, 2, 32, 400]) good(run({ stage, number, approaches: two }), `${stage} ${number}`);
  for (const stage of ["building", "checking"] as const) {
    for (const state of ["waiting", "writing", "written", "testing", "passed", "failed", "dropped"] as const) {
      for (const [text, tested] of [["", 0], [code, 0], [code, 900]] as const) good(run({ stage, approaches: [approach({ code: text, state, tested }), approach({ name: "Dijkstra" })] }), `${stage} ${state} ${tested}`);
    }
  }
  expect(chance(1)).toBe(chance(1));
});
