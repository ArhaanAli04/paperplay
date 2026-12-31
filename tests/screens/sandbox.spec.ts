/** The sandbox in real browsers: Day 15's bad code again, and the known code with exactly the server's records. */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import type { Answer, Case } from "../../sandbox/box.ts";
import type { Job } from "../../sandbox/browser/run.ts";
import type { StepRecord } from "../../player/formats/types.ts";

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url));
const read = (name: string) => readFileSync(path(name), "utf8");
const bad: { code: string; why: string; says: string }[] = JSON.parse(read("sandbox/bad-code.json"));
const CASE = { example: { list: [3, 1, 2] }, settings: { most: 2 } };
const job = (code: string): Job => ({ approach: "made-up", code, ...CASE });
const GOOD = "function method(example, settings, record) { record('fine', {}, 1); return { sum: example.list.reduce((a, b) => a + b) } }";
const LOOP = "function method() { while (true) {} }";

const open = (page: Page) => page.goto("http://127.0.0.1:4174/sandbox.html");
const run = (page: Page, jobs: Job[], stopAfter?: number) => page.evaluate(({ text, after }) => window.runHere(JSON.parse(text), after), { text: JSON.stringify(jobs), after: stopAfter });

test("bad code is stopped with a plain reason, and good code runs right after it", async ({ page }) => {
  await open(page);
  const quick = bad.filter(({ why }) => why !== "time");
  expect(quick.length).toBeGreaterThan(20);
  const ran = await run(page, quick.flatMap(({ code }) => [job(code), job(GOOD)]));
  for (const [i, { code, why, says }] of quick.entries()) {
    const [stopped, good] = [ran[2 * i], ran[2 * i + 1]];
    expect(stopped, code).toMatchObject({ ok: false, why });
    if (stopped?.ok === false) expect(stopped.problems.join(" "), code).toContain(says);
    expect(good, `after ${code}`).toMatchObject({ ok: true, record: { result: { sum: 6 } } });
  }
});

test("endless code is stopped by the sandbox itself, and the page answers all the time", async ({ page }) => {
  await open(page);
  const slow = bad.filter(({ why }) => why === "time");
  expect(slow.length).toBeGreaterThan(3);
  const button = page.getByRole("button");
  // Each in a worker of its own, all at once
  const all = Promise.all(slow.map(({ code }) => run(page, [job(code)])));
  for (let i = 1; i <= 20; i++) {
    const before = Date.now();
    await button.click();
    await expect(button).toHaveText(String(i));
    expect(Date.now() - before).toBeLessThan(1500);
  }
  for (const [ran] of await all) expect(ran).toMatchObject({ ok: false, why: "time", problems: [expect.stringContaining("Does it ever end?")] });
});

test("the page can stop it at any moment", async ({ page }) => {
  await open(page);
  // The engine is there already, so only the code takes time
  await run(page, [job(GOOD)]);
  const before = Date.now();
  const ran = await run(page, [job(GOOD), job(LOOP), job(GOOD)], 1500);
  expect(Date.now() - before).toBeLessThan(4000);
  expect(ran).toMatchObject([{ ok: true }, { ok: false, why: "stopped" }, { ok: false, why: "stopped" }]);
});

test("a browser without the internet says so, and tries again the next time", async ({ page }) => {
  await open(page);
  await page.route("**/*.wasm", (route) => route.abort(), { times: 1 });
  expect(await run(page, [job(GOOD)])).toMatchObject([{ ok: false, why: "offline" }]);
  expect(await run(page, [job(GOOD)])).toMatchObject([{ ok: true }]);
});

const concepts = readdirSync(path("tests/known-concepts"), { withFileTypes: true }).flatMap((one) => (one.isDirectory() ? [one.name] : []));
for (const concept of concepts) {
  test(`${concept}: this browser and the server record the same, character for character`, async ({ page }) => {
    await open(page);
    const about: { approaches: { id: string }[] } = JSON.parse(read(`tests/known-concepts/${concept}/about.json`));
    for (const { id } of about.approaches) {
      const code = read(`tests/known-concepts/${concept}/${id}.js`);
      const text = read(`tests/known-concepts/${concept}/${id}.record.json`);
      const saved: StepRecord = JSON.parse(text);
      const { example, settings, seed = 1 } = saved;
      const [here] = await run(page, [{ approach: id, code, example, settings, seed }]);
      if (!here?.ok) throw new Error(JSON.stringify(here));
      const { units: _, ...wanted } = saved;
      expect(JSON.stringify(here.record)).toBe(JSON.stringify(wanted));
      // And what the server's own process answers right now
      const one: Case = { example, settings, seed };
      const child = spawnSync(process.execPath, [path("sandbox/server/child.ts")], { input: JSON.stringify({ code, cases: [one] }), encoding: "utf8", maxBuffer: 1e8 });
      const server: Answer = JSON.parse(child.stdout.split("\n")[1] ?? "");
      expect(server).toEqual({ ok: true, answer: JSON.stringify({ steps: here.record.steps, result: here.record.result }) });
      process.stdout.write(`sandbox: ${id} on the ${test.info().project.name}: ${Math.round(here.took)} ms\n`);
    }
  });
}
