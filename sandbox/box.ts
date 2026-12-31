/**
 * Runs one method of AI-written code on one example, inside QuickJS. This file knows no server and no browser: both give it
 * an engine and a clock. The code in the box can reach nothing but its example, its settings, "record" and random numbers.
 *
 * What comes back is still untrusted. Whoever calls this puts the record together and checks it with the rules of
 * player/formats/ before anything reads it.
 */
import { DefaultIntrinsics, type Disposable, type QuickJSContext, type QuickJSHandle, type QuickJSRuntime, type QuickJSWASMModule, Scope } from "quickjs-emscripten-core";
import type { Facts } from "../player/formats/types.ts";

export const LIMITS = {
  /** Milliseconds of work. A slow processor gets more real time for them, so the same code passes everywhere. */
  work: 2000,
  memory: 64 * 1024 * 1024,
  /** Deep enough for about 1,400 calls inside each other. With more, the engine would run into the end of its host's own. */
  stack: 256 * 1024,
  /** As many as a step record may have. */
  steps: 300,
  /** As large as a step record may be, in characters. */
  answer: 1_000_000,
  /** Characters of an error that are passed on. */
  error: 400,
};

export interface Case {
  example: Facts;
  settings: Facts;
  /** The fixed number that all random numbers start from. */
  seed: number;
}

/** Why there's no record. "time", "memory" and "error" are the code's own fault, and "sandbox" is ours. */
export type Why = "time" | "memory" | "error" | "record" | "sandbox";
/** The steps and the result as JSON text, or one plain sentence for whoever wrote the code. */
export type Answer = { ok: true; answer: string } | { ok: false; why: Why; problem: string };

const no = (why: Why, problem: string): Answer => ({ ok: false, why, problem });
export const TOO_LONG = no("time", `It worked for more than ${LIMITS.work / 1000} seconds. Does it ever end?`);
const TOO_MUCH = no("memory", "It used more than 64 MB of memory.");
/** Without any memory left, the engine can't even say so. Code that throws "null" by itself is very rare. */
const NOTHING_SAID = no("memory", "It stopped without a reason, most likely because it used more than 64 MB of memory.");
const TOO_DEEP = no("error", "It called itself too many times inside itself.");

/**
 * Runs before the method, so the method can't change what stands here. It gives back three functions: one that keeps the
 * example ready, one that runs the method, and one that puts an error into a few words.
 */
const SET_UP = `(() => {
  const { stringify, parse } = JSON;
  const { imul } = Math;
  const [text, Wrong] = [String, Error];
  const slice = Function.prototype.call.bind(String.prototype.slice);
  // Nothing in here may differ from one run to the next
  for (const name of ["WeakRef", "FinalizationRegistry", "SharedArrayBuffer", "Atomics", "performance"]) delete globalThis[name];
  const job = (input) => {
    const { example, settings, seed } = parse(input);
    let state = seed >>> 0;
    // mulberry32: random numbers from 0 up to 1, the same ones every time for the same start
    const random = () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let mixed = state;
      mixed = imul(mixed ^ (mixed >>> 15), mixed | 1);
      mixed ^= mixed + imul(mixed ^ (mixed >>> 7), mixed | 61);
      return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    };
    Math.random = random;
    return { example, settings, random };
  };
  const run = ({ example, settings, random }, method) => {
    if (typeof method !== "function") throw new Wrong("the code has no function called method");
    const steps = [];
    const record = (kind, facts, count) => {
      if (steps.length >= ${LIMITS.steps}) throw new Wrong("it recorded more than ${LIMITS.steps} steps");
      // Copied at once, because the method goes on changing its own lists
      steps[steps.length] = { n: steps.length + 1, kind: text(kind), facts: parse(stringify(facts ?? {})), count };
    };
    const result = method(example, settings, record, random);
    return stringify({ steps, result: result ?? {} });
  };
  const say = (error) => {
    if (error === null || typeof error !== "object") return slice(text(error), 0, ${LIMITS.error});
    return slice(slice(text(error.name), 0, 60) + ": " + slice(text(error.message), 0, 300) + " " + slice(text(error.stack ?? ""), 0, 200), 0, ${LIMITS.error});
  };
  return { job, run, say };
})()`;

/** "clock" gives the milliseconds of work so far. "start" makes a new engine. */
export class Box {
  private engine: QuickJSWASMModule | undefined;
  private readonly start: () => Promise<QuickJSWASMModule>;
  private readonly clock: () => number;

  constructor(start: () => Promise<QuickJSWASMModule>, clock: () => number) {
    [this.start, this.clock] = [start, clock];
  }

  async run(code: string, one: Case): Promise<Answer> {
    this.engine ??= await this.start();
    const runtime = this.engine.newRuntime();
    let box: QuickJSContext | undefined;
    let answer: Answer;
    try {
      box = prepared(runtime);
      answer = inside(box, runtime, code, one, this.clock);
    } catch (error) {
      // The engine itself broke off, not the code in it. A very deep call can do that
      this.engine = undefined;
      return error instanceof RangeError ? TOO_DEEP : no("sandbox", "The sandbox stopped working on this code.");
    }
    try {
      box.dispose();
      runtime.dispose();
    } catch {
      this.engine = undefined;
    }
    // An engine never gives back memory that it once had
    if (!answer.ok && answer.why === "memory") this.engine = undefined;
    return answer;
  }
}

function prepared(runtime: QuickJSRuntime): QuickJSContext {
  runtime.setMemoryLimit(LIMITS.memory);
  runtime.setMaxStackSize(LIMITS.stack);
  return runtime.newContext({ intrinsics: { ...DefaultIntrinsics, Date: false } });
}

const inside = (box: QuickJSContext, runtime: QuickJSRuntime, code: string, one: Case, clock: () => number): Answer =>
  Scope.withScope((scope) => {
    /** Everything taken out of the engine has to be given back to it. */
    const keep = <T extends Disposable>(taken: T): T => scope.manage(taken);
    // As a script and never as a module, so there's nothing to import from
    const script = (text: string, name: string) => keep(box.evalCode(text, name, { type: "global" }));
    const call = (work: QuickJSHandle, ...given: QuickJSHandle[]) => keep(box.callFunction(work, box.undefined, ...given));

    const until = clock() + LIMITS.work;
    let late = false;
    // The engine asks this again and again while the code works. Once it's late, it stays late
    runtime.setInterruptHandler(() => (late ||= clock() > until));

    const tools = script(SET_UP, "sandbox").unwrap();
    const tool = (name: string) => keep(box.getProp(tools, name));
    const [job, run, say] = [tool("job"), tool("run"), tool("say")];
    const ready = call(job, keep(box.newString(JSON.stringify(one)))).unwrap();

    const failed = (error: QuickJSHandle): Answer => {
      const said = late ? undefined : call(say, error);
      if (late || !said) return TOO_LONG;
      if (box.sameValue(error, box.null)) return NOTHING_SAID;
      const words = said.error ? "it can't be shown" : tidy(box.getString(said.value));
      if (words.startsWith("InternalError: out of memory")) return TOO_MUCH;
      if (words.startsWith("InternalError: stack overflow")) return TOO_DEEP;
      return no("error", `It stopped with an error: ${words}`);
    };

    const written = script(code, "method.js");
    if (written.error) return failed(written.error);
    const method = script('typeof method === "function" ? method : undefined', "sandbox").unwrap();
    const back = call(run, ready, method);
    if (back.error) return failed(back.error);
    if (box.typeof(back.value) !== "string") return no("record", "What came back isn't a record.");
    // Its length is known without taking the text out of the box
    if (box.getNumber(keep(box.getProp(back.value, "length"))) > LIMITS.answer) return no("record", "The record is larger than 1 MB.");
    return { ok: true, answer: box.getString(back.value) };
  });

/** On one line, and without the places in our own code. */
const tidy = (words: string) => words.replaceAll(/\s+/g, " ").replaceAll(/ at (?:\w+ )?\(?sandbox:.*/g, "").trim();
