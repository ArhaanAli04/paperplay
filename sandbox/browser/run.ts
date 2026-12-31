/**
 * The only way for AI-written code to run in the browser. It starts the worker, watches it from outside, and checks what
 * comes back with the same rules as every step record. The engine is loaded only when it's needed for the first time.
 */
import engineAt from "@jitl/quickjs-wasmfile-release-sync/wasm?url";
import { readRecord } from "../../player/formats/check.ts";
import type { Facts, StepRecord } from "../../player/formats/types.ts";
import type { Why } from "../box.ts";
import type { Ask, Said } from "./worker.ts";

export interface Job {
  approach: string;
  code: string;
  example: Facts;
  settings: Facts;
  seed?: number | undefined;
}
/** "offline" means that the engine couldn't be loaded, and "stopped" that somebody didn't want to wait any longer. */
export type Ran = { ok: true; record: StepRecord; took: number } | { ok: false; why: Why | "offline" | "stopped"; problems: string[] };

/** Real milliseconds for one job. The box stops it after 10 seconds by itself, so this is for what nobody thought of. */
const HARD_STOP = 15_000;

let engine: Promise<ArrayBuffer> | undefined;
/** Kept for the next time, unless it didn't work. */
function loaded(): Promise<ArrayBuffer> {
  engine ??= fetch(engineAt).then((answer) => {
    if (!answer.ok) throw new Error(`The engine answered ${answer.status}.`);
    return answer.arrayBuffer();
  });
  engine.catch(() => {
    engine = undefined;
  });
  return engine;
}

const no = (why: Extract<Ran, { ok: false }>["why"], ...problems: string[]): Ran => ({ ok: false, why, problems });

/** One answer for each job, in the same order. After "stop", nothing of it runs any more. */
export async function runHere(jobs: Job[], stop?: AbortSignal): Promise<Ran[]> {
  let bytes: ArrayBuffer;
  try {
    bytes = await loaded();
  } catch {
    return jobs.map(() => no("offline", "The engine couldn't be loaded."));
  }
  const done: Ran[] = [];
  if (!stop?.aborted) {
    await new Promise<void>((end) => {
      const worker = new Worker(new URL("worker.ts", import.meta.url), { type: "module", name: "sandbox" });
      let late: ReturnType<typeof setTimeout> | undefined;
      const over = (last?: Ran) => {
        clearTimeout(late);
        worker.terminate();
        if (last) done.push(last);
        end();
      };
      const wait = () => {
        clearTimeout(late);
        late = setTimeout(() => over(no("time", `It was stopped from outside after ${HARD_STOP / 1000} seconds.`)), HARD_STOP);
      };
      stop?.addEventListener("abort", () => over(), { once: true });
      // Without the internet, the worker's own file may be what's missing
      worker.addEventListener("error", () => over(navigator.onLine ? no("sandbox", "The sandbox didn't start.") : no("offline", "The sandbox couldn't be loaded.")));
      worker.addEventListener("message", ({ data }: MessageEvent<Said>) => {
        const job = jobs[done.length];
        if (job) done.push(checked(job, data));
        if (done.length === jobs.length) over();
        else wait();
      });
      wait();
      const ask: Ask = { engine: bytes, jobs: jobs.map(({ code, example, settings, seed = 1 }) => ({ code, one: { example, settings, seed } })) };
      worker.postMessage(ask, []);
    });
  }
  const last = done.at(-1);
  const rest = stop?.aborted || !last || last.ok ? no("stopped", "It was stopped.") : last;
  return jobs.map((_, i) => done[i] ?? rest);
}

/** The example, the settings and the seed come from us, never from the code. So it can't change what it was asked. */
function checked({ approach, example, settings, seed = 1 }: Job, { answer, took }: Said): Ran {
  if (!answer.ok) return no(answer.why, answer.problem);
  // The code may have made anything of it, "null" too
  const back: Partial<StepRecord> | null = JSON.parse(answer.answer);
  const read = readRecord(JSON.stringify({ version: 1, approach, example, settings, seed, steps: back?.steps, result: back?.result }));
  return read.ok ? { ok: true, record: read.value, took } : no("record", ...read.problems);
}
