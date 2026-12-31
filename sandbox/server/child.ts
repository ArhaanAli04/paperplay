/**
 * The sandbox on the server: a process of its own, without keys, files or a way to the internet. It reads one job from its
 * input and writes one line for each example, as soon as it's done with it. The first line says that it's ready.
 * Who starts it has to watch the real time and stop it from outside. See README.md for how.
 */
import { text } from "node:stream/consumers";
import variant from "@jitl/quickjs-wasmfile-release-sync";
import { newQuickJSWASMModuleFromVariant, newVariant } from "quickjs-emscripten-core";
import { type Answer, Box, type Case, TOO_LONG } from "../box.ts";

export interface Job {
  code: string;
  cases: Case[];
}

/** Code that never ends would do that with every example. Nobody has to wait for all of them. */
const ENOUGH = 3;

// The time that this process really worked. On a slow or busy machine that's much less than the time that passed
const clock = () => (process.threadCpuUsage?.() ?? process.cpuUsage()).user / 1000;
const say = (line: unknown) => process.stdout.write(`${JSON.stringify(line)}\n`);

const { code, cases }: Job = JSON.parse(await text(process.stdin));
/** A second wall around the memory: the engine as a whole can't get more than this, whatever happens in it. One unit is 64 KB. */
const wasmMemory = () => new WebAssembly.Memory({ initial: 256, maximum: 1536 });
const engine = async () => {
  // Without this, the memory of the engine before this one stays for a while, and the server has only 512 MB
  globalThis.gc?.();
  return newQuickJSWASMModuleFromVariant(newVariant(variant, { wasmMemory: wasmMemory() }));
};
const box = new Box(engine, clock);
say("ready");
let slow = 0;
for (const one of cases) {
  const answer: Answer = slow < ENOUGH ? await box.run(code, one) : TOO_LONG;
  if (!answer.ok && answer.why === "time") slow++;
  say(answer);
}
