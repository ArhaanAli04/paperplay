import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Example, Step, StepRecord } from "./types.ts";

const here = dirname(fileURLToPath(import.meta.url));

export type Outcome = { ok: true; record: StepRecord } | { ok: false; error: string };

/** Runs AI-written code on some examples, and never outside QuickJS. */
export async function runMethod(approach: string, code: string, examples: Example[]): Promise<Outcome[]> {
  const output = await inChild(JSON.stringify({ code, examples }), 5000 + examples.length * 2500);
  if (output === null) return examples.map(() => ({ ok: false, error: "The sandbox was stopped from outside." }));
  const answers = JSON.parse(output) as ({ ok: true; record: string } | { ok: false; error: string })[];
  return answers.map((answer, i) => {
    if (!answer.ok) return answer;
    const example = examples[i];
    if (!example) throw new Error("the sandbox answered more often than it was asked");
    return shape(approach, example, answer.record);
  });
}

function inChild(input: string, limitMs: number): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ["--permission", `--allow-fs-read=${dirname(here)}`, "--disable-warning=ExperimentalWarning", join(here, "sandbox-child.ts")],
      { env: {}, stdio: ["pipe", "pipe", "pipe"], timeout: limitMs, killSignal: "SIGKILL" },
    );
    let out = "";
    let errors = "";
    child.stdout.on("data", (part: Buffer) => (out += part.toString("utf8")));
    child.stderr.on("data", (part: Buffer) => (errors += part.toString("utf8")));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(out);
      else if (code === null) resolve(null);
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
      steps: steps as Step[],
      result: (result ?? null) as StepRecord["result"],
    },
  };
}
