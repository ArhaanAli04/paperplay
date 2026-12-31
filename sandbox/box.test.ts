import { newQuickJSWASMModuleFromVariant } from "quickjs-emscripten-core";
import variant from "@jitl/quickjs-wasmfile-release-sync";
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import type { Facts } from "../player/formats/types.ts";
import { type Answer, Box, type Case, LIMITS, TOO_LONG } from "./box.ts";

// The process around the box is tested in agents/tests/test_sandbox.py. Here it's only the box, as the browser will use it too

const processor = () => process.cpuUsage().user / 1000;
const box = (clock = processor) => new Box(() => newQuickJSWASMModuleFromVariant(variant), clock);
const CASE: Case = { example: { list: [3, 1, 2] }, settings: { most: 2 }, seed: 1 };
const method = (body: string) => `function method(example, settings, record, random) { ${body} }`;
const said = (answer: Answer): { steps: { facts: Facts; count: number }[]; result: Facts } => {
  if (!answer.ok) throw new Error(answer.problem);
  return JSON.parse(answer.answer);
};

test("a method gets its example, its settings and random numbers, and gives back its steps", async () => {
  const code = method(`
    const sorted = [];
    for (const one of example.list.toSorted()) {
      sorted.push(one);
      record("placed", { sorted }, sorted.length);
    }
    return { sorted, most: settings.most };`);
  expect(said(await box().run(code, CASE))).toEqual({
    steps: [
      { n: 1, kind: "placed", facts: { sorted: [1] }, count: 1 },
      { n: 2, kind: "placed", facts: { sorted: [1, 2] }, count: 2 },
      { n: 3, kind: "placed", facts: { sorted: [1, 2, 3] }, count: 3 },
    ],
    result: { sorted: [1, 2, 3], most: 2 },
  });
});

test("a slow processor gets more time, and the same amount of work", async () => {
  // This clock moves only when it's asked, so nothing here depends on how fast this machine is
  let asked = 0;
  const slow = box(() => (asked += 1));
  const endless = await slow.run(method("while (true) {}"), CASE);
  expect(endless).toEqual(TOO_LONG);
  expect(asked).toBeGreaterThan(LIMITS.work);
});

test("code that catches its own stop is stopped all the same", async () => {
  const stubborn = method("while (true) { try { while (true) {} } catch {} finally { continue; } }");
  expect(await box().run(stubborn, CASE)).toEqual(TOO_LONG);
});

test("after each kind of failure, the same box still runs good code", async () => {
  const one = box();
  const good = method('record("fine", {}, 1); return { sum: example.list.reduce((a, b) => a + b) };');
  const bad = {
    memory: "const all = []; while (true) all.push(new Array(1000).fill(7))",
    "deep call": "const deep = (n) => deep(n + 1) + 1; return deep(0)",
    "deep list": "let deep = []; for (let i = 0; i < 2e5; i++) deep = [deep]; return { deep }",
    thrown: "throw undefined",
    "wrong shape": "return 7n",
  };
  for (const [name, body] of Object.entries(bad)) {
    expect((await one.run(method(body), CASE)).ok, name).toBe(false);
    expect(said(await one.run(good, CASE)).result, `after ${name}`).toEqual({ sum: 6 });
  }
});

test("replacing the tools of the box changes nothing about what's counted and copied", async () => {
  const code = `
    JSON.stringify = () => "{}"; JSON.parse = () => ({}); Math.imul = () => 0; String.prototype.slice = () => "changed";
    Array.prototype.push = () => 0; Object.defineProperty(Array.prototype, "0", { set() { throw new Error("mine"); } });
    ${method('for (let i = 0; i < 400; i++) record("step", { i }, i);')}`;
  const answer = await box().run(code, CASE);
  expect(answer.ok).toBe(false);
  expect(answer).not.toMatchObject({ why: "sandbox" });
});

test("a very long error is cut before it leaves the box", async () => {
  const answer = await box().run(method('throw new Error("x".repeat(2e7))'), CASE);
  expect(answer).toMatchObject({ ok: false, why: "error" });
  expect(JSON.stringify(answer).length).toBeLessThan(600);
});

const known = new URL("../tests/known-concepts/", import.meta.url);
const concepts = readdirSync(known, { withFileTypes: true }).filter((one) => one.isDirectory());
test.each(concepts.map((one) => one.name))("the known code for %s gives its saved records", async (concept) => {
  const read = (name: string) => readFileSync(new URL(`${concept}/${name}`, known), "utf8");
  const about: { seed: number; approaches: { id: string }[] } = JSON.parse(read("about.json"));
  for (const { id } of about.approaches) {
    const saved: Pick<Case, "example" | "settings"> & { steps: unknown; result: unknown } = JSON.parse(read(`${id}.record.json`));
    const answer = await box().run(read(`${id}.js`), { example: saved.example, settings: saved.settings, seed: about.seed });
    expect(said(answer), id).toEqual({ steps: saved.steps, result: saved.result });
  }
});
