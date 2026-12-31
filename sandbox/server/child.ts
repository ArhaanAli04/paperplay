/**
 * The sandbox on the server: a process of its own, without keys, files or a way to the internet. It reads one job from its
 * input and writes one line for each example, as soon as it's done with it. The first line says that it's ready.
 * Who starts it has to watch the real time and stop it from outside. See README.md for how.
 */
import { text } from "node:stream/consumers";
import { type Answer, type Case, TOO_LONG } from "../box.ts";
import { box, ENOUGH, say } from "./engine.ts";

export interface Job {
  code: string;
  cases: Case[];
}

const { code, cases }: Job = JSON.parse(await text(process.stdin));
await say("ready");
let slow = 0;
for (const one of cases) {
  const answer: Answer = slow < ENOUGH ? await box.run(code, one) : TOO_LONG;
  if (!answer.ok && answer.why === "time") slow++;
  await say(answer);
}
