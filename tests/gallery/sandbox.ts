/** Gives tests the sandbox of the browser, with a button that shows whether the page still answers. It isn't part of the app. */
import { type Job, type Ran, runHere } from "../../sandbox/browser/run.ts";

declare global {
  interface Window {
    /** Runs the jobs, and stops them after some milliseconds if there's a number. */
    runHere: (jobs: Job[], stopAfter?: number) => Promise<Ran[]>;
  }
}

window.runHere = (jobs, stopAfter) => runHere(jobs, stopAfter === undefined ? undefined : AbortSignal.timeout(stopAfter));

const button = document.querySelector("button");
button?.addEventListener("click", () => {
  button.textContent = String(Number(button.textContent) + 1);
});
