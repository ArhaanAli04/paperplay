/** The box as every process of the server uses it, and how such a process speaks. */
import variant from "@jitl/quickjs-wasmfile-release-sync";
import { newQuickJSWASMModuleFromVariant, newVariant } from "quickjs-emscripten-core";
import { Box } from "../box.ts";

/** Code that never ends would do that with every example. Nobody has to wait for all of them. */
export const ENOUGH = 3;

// The time that this process really worked. On a slow or busy machine that's much less than the time that passed
const clock = () => (process.threadCpuUsage?.() ?? process.cpuUsage()).user / 1000;
/** A second wall around the memory: the engine as a whole can't get more than this, whatever happens in it. One unit is 64 KB. */
const wasmMemory = () => new WebAssembly.Memory({ initial: 256, maximum: 1536 });
const engine = async () => {
  // Without this, the memory of the engine before this one stays for a while, and the server has only 512 MB
  globalThis.gc?.();
  return newQuickJSWASMModuleFromVariant(newVariant(variant, { wasmMemory: wasmMemory() }));
};

export const box = new Box(engine, clock);
/** One line of what this process says. It ends once whoever listens has taken it, so nothing piles up here. */
export const say = (line: unknown) =>
  new Promise<void>((taken, failed) => {
    process.stdout.write(`${JSON.stringify(line)}\n`, (error) => (error ? failed(error) : taken()));
  });
