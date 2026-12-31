/**
 * The trial runs its methods in the sandbox of the app, which Day 15 built. Only the way back is its own: a trial wants to
 * see a record that breaks a rule of its shape too, with the words that its results already use.
 */
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { Answer } from "../sandbox/box.ts";
import type { Example, Step, StepRecord } from "./types.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export type Outcome = { ok: true; record: StepRecord } | { ok: false; error: string };

/** Runs AI-written code on some examples, and never outside QuickJS. */
export async function runMethod(approach: string, code: string, examples: Example[]): Promise<Outcome[]> {
  const cases = examples.map(({ input, settings, seed }) => ({ example: input, settings, seed }));
  const [ready, ...lines] = await inChild(JSON.stringify({ code, cases }), 5000 + examples.length * 2500);
  if (ready !== '"ready"') throw new Error("the sandbox didn't start");
  return examples.map((example, i) => {
    const line = lines[i];
    if (!line) return { ok: false, error: "The sandbox was stopped from outside." };
    const said: Answer = JSON.parse(line);
    return said.ok ? shape(approach, example, said.answer) : { ok: false, error: said.problem };
  });
}

function inChild(input: string, limitMs: number): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const walls = ["--permission", `--allow-fs-read=${at("../sandbox")}`, `--allow-fs-read=${at("../node_modules")}`, "--disable-warning=ExperimentalWarning"];
    const child = spawn(process.execPath, [...walls, at("../sandbox/server/child.ts")], { env: {}, stdio: ["pipe", "pipe", "pipe"], timeout: limitMs, killSignal: "SIGKILL" });
    let [out, errors] = ["", ""];
    child.stdout.setEncoding("utf8").on("data", (part: string) => (out += part));
    child.stderr.setEncoding("utf8").on("data", (part: string) => (errors += part));
    child.on("error", reject);
    child.on("close", (code) => {
      // Only whole lines count. Without a code, it was stopped from outside
      if (code === 0 || code === null) resolve(out.split("\n").slice(0, -1));
      else reject(new Error(`the sandbox process failed: ${errors.slice(0, 500)}`));
    });
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

/** What comes back from the sandbox is untrusted, so its shape is checked before anything uses it. */
function shape(approach: string, example: Example, text: string): Outcome {
  let answer: unknown;
  try {
    answer = JSON.parse(text);
  } catch {
    return { ok: false, error: "What came back isn't JSON." };
  }
  const { steps, result } = (answer ?? {}) as { steps?: unknown; result?: unknown };
  if (!Array.isArray(steps) || steps.length === 0) return { ok: false, error: "It recorded no step." };
  for (const [i, step] of steps.entries()) {
    const { n, kind, facts, count } = (step ?? {}) as Partial<Step>;
    const fine =
      n === i + 1 &&
      typeof kind === "string" &&
      typeof facts === "object" &&
      facts !== null &&
      !Array.isArray(facts) &&
      typeof count === "number" &&
      Number.isFinite(count);
    if (!fine) return { ok: false, error: `Step ${i + 1} needs a kind, an object with facts, and a number as its count.` };
  }
  return {
    ok: true,
    record: {
      version: 1,
      approach,
      example: example.input,
      settings: example.settings,
      seed: example.seed,
      steps: steps as Step[],
      result: (result ?? null) as StepRecord["result"],
    },
  };
}
