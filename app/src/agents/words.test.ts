import { expect, test } from "vitest";
import { chance } from "../look/dust.ts";
import { dots, formOf, laid } from "./forms.ts";
import type { Run } from "./server.ts";
import { stepsDone, wordsFor } from "./words.ts";

const run = (more: Partial<Run>): Run => ({ id: "1", concept: "Shortest route", stage: "finding", agent: "finder", reason: "", number: 2, unit: "papers", says: "Brings two.", approaches: [], visual: null, ...more });
const two = [{ name: "A*", code: "" }, { name: "Dijkstra", code: "" }];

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

test("the six are counted in their order", () => {
  expect(stepsDone(undefined)).toBe(0);
  expect(stepsDone(run({ agent: "reviewer", stage: "reviewing" }))).toBe(5);
  expect(stepsDone(run({ agent: null, stage: "waiting_for_you" }))).toBe(2);
  expect(stepsDone(run({ agent: null, stage: "ready" }))).toBe(6);
});

test("papers and dots stay inside the room and don't touch each other, whatever their number", () => {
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
      const dust = dots(many, room);
      for (let i = 0; i < many; i++) {
        const { x, y } = dust(i, 9);
        expect(x > room.x && x < room.x + room.width && y > room.y && y < room.y + room.height).toBe(true);
      }
    }
  }
});

test("every stage has a form, and no grain gets lost", () => {
  const room = { x: 20, y: 70, width: 350, height: 480 };
  const code = "function search(town) {\n  return town;\n}";
  for (const stage of ["finding", "deciding", "waiting_for_you", "checking", "drawing", "ready", "stopped"] as const) {
    for (const number of [null, 0, 2, 32, 400]) {
      const { form } = formOf(run({ stage, number, approaches: [{ name: "A*", code }, { name: "Dijkstra", code }] }), room);
      for (const time of [0, 0.5, 3, 40]) for (let i = 0; i < 520; i += 7) expect(Object.values(form(i, time)).every((value) => !Number.isNaN(value)), `${stage} ${number}`).toBe(true);
    }
  }
  expect(chance(1)).toBe(chance(1));
});
