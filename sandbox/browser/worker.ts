/**
 * The sandbox in the browser: a worker of its own, which the page can end at any moment. It gets the engine and the jobs in
 * one message, and answers with one message for each job. Where the app is online, Cloudflare sends this file with a rule of
 * its own: from in here, nothing at all can be loaded or sent. See app/public/_headers.
 */
import variant from "@jitl/quickjs-wasmfile-release-sync";
import { newQuickJSWASMModuleFromVariant, newVariant } from "quickjs-emscripten-core";
import { type Answer, Box, type Case } from "../box.ts";

export interface Ask {
  /** The file of the engine, as the page loaded it. */
  engine: ArrayBuffer;
  jobs: { code: string; one: Case }[];
}
export interface Said {
  answer: Answer;
  /** Milliseconds that the code took. */
  took: number;
}

/** The types for workers can't be loaded beside the ones for pages. */
declare const self: { addEventListener: (type: "message", listener: (event: MessageEvent<Ask>) => void) => void; postMessage: (said: Said, handedOver: []) => void; reportError: (problem: unknown) => void };

/**
 * A browser doesn't say how long the processor worked, only how much time passed. Whatever runs here has passed on the
 * server already, so the limit may be wide: a phone gets five times the server's time for the same work.
 */
const PATIENCE = 5;
const clock = () => performance.now() / PATIENCE;

self.addEventListener("message", ({ data: { engine, jobs } }) => {
  void (async () => {
    const wasmModule = await WebAssembly.compile(engine);
    // The same second wall around the memory as on the server
    const start = () => newQuickJSWASMModuleFromVariant(newVariant(variant, { wasmModule, wasmMemory: new WebAssembly.Memory({ initial: 256, maximum: 1536 }) }));
    const box = new Box(start, clock);
    for (const { code, one } of jobs) {
      const began = performance.now();
      const answer = await box.run(code, one);
      self.postMessage({ answer, took: performance.now() - began }, []);
    }
    // The page hears of it as an error of this worker
  })().catch(self.reportError);
});
