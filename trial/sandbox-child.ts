/**
 * Runs in a process of its own, without any settings, keys or files to write. It reads one job from its input,
 * runs the method in QuickJS, and prints what came back. Day 15 builds the full sandbox.
 */
import { getQuickJS, shouldInterruptAfterDeadline } from "quickjs-emscripten";
import type { Example } from "./types.ts";

const LIMITS = { ms: 2000, memoryBytes: 64 * 1024 * 1024, stackBytes: 512 * 1024, steps: 300, recordBytes: 1_000_000 };

/** Set up inside the sandbox before the method. The random numbers are the ones from random.ts. */
const setUp = (seed: number) => `(() => {
  const steps = [];
  let state = ${seed >>> 0};
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  Math.random = random;
  delete globalThis.Date;
  const { stringify, parse } = JSON;
  globalThis.__run = (method, example, settings) => {
    if (typeof method !== "function") throw new Error("the code has no function called method");
    const record = (kind, facts, count) => {
      if (steps.length >= ${LIMITS.steps}) throw new Error("more than ${LIMITS.steps} steps");
      steps.push({ n: steps.length + 1, kind: String(kind), facts: parse(stringify(facts ?? {})), count });
    };
    const result = method(example, settings, record, random);
    return stringify({ steps, result: result === undefined ? null : result });
  };
})()`;

const chunks: Buffer[] = [];
for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
const job = JSON.parse(Buffer.concat(chunks).toString("utf8")) as { code: string; examples: Example[] };
const engine = await getQuickJS();

function run(example: Example): { ok: true; record: string } | { ok: false; error: string } {
  const runtime = engine.newRuntime();
  runtime.setMemoryLimit(LIMITS.memoryBytes);
  runtime.setMaxStackSize(LIMITS.stackBytes);
  runtime.setInterruptHandler(shouldInterruptAfterDeadline(Date.now() + LIMITS.ms));
  const box = runtime.newContext();
  try {
    const input = JSON.stringify(JSON.stringify(example.input));
    const settings = JSON.stringify(JSON.stringify(example.settings));
    let answer = "";
    for (const part of [
      setUp(example.seed),
      job.code,
      `__run(typeof method === "function" ? method : undefined, JSON.parse(${input}), JSON.parse(${settings}))`,
    ]) {
      const outcome = box.evalCode(part, "method.js");
      if (outcome.error) {
        const error = box.dump(outcome.error) as { name?: string; message?: string; stack?: string } | string;
        outcome.error.dispose();
        const text = typeof error === "string" ? error : `${error.name}: ${error.message} ${error.stack ?? ""}`;
        return { ok: false, error: explain(text.replace(/\s+/g, " ").trim().slice(0, 400)) };
      }
      const value: unknown = box.dump(outcome.value);
      answer = typeof value === "string" ? value : "";
      outcome.value.dispose();
    }
    if (answer.length > LIMITS.recordBytes) return { ok: false, error: "The record is over 1 MB." };
    return { ok: true, record: answer };
  } finally {
    // After running out of memory the engine can't always tidy up. The process ends right after, so that's fine.
    try {
      box.dispose();
      runtime.dispose();
    } catch {
      /* nothing left to do */
    }
  }
}

function explain(error: string): string {
  if (error.includes("interrupted")) return `It ran for more than ${LIMITS.ms / 1000} seconds.`;
  if (error.includes("out of memory")) return "It used more than 64 MB of memory.";
  return `It stopped with an error: ${error}`;
}

// Code that hangs would hang on every example, so three are enough
let hung = 0;
const answers = job.examples.map((example) => {
  if (hung >= 3) return { ok: false, error: explain("interrupted") };
  const answer = run(example);
  if (!answer.ok && answer.error === explain("interrupted")) hung++;
  return answer;
});
process.stdout.write(JSON.stringify(answers));
