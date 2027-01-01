/**
 * Runs the Checker's tests on one method. It's a process like child.ts, with the same walls and the same way to speak:
 * "ready", then one line for each example. It goes on until all are done, or until whoever started it has seen enough.
 */
import { text } from "node:stream/consumers";
import { functionsOf, type Question, testOne, type Tests } from "../tests.ts";
import { box, ENOUGH, say } from "./engine.ts";

const { questions, ...tests }: Tests & { questions: Question[] } = JSON.parse(await text(process.stdin));
await say("ready");
const lacks = await box.lacks(tests.tests, functionsOf(tests));
if (lacks !== undefined) await say({ broken: lacks });
let slow = 0;
for (const question of lacks === undefined ? questions : []) {
  const tested = await testOne(box, tests, question);
  await say(tested);
  if ("broken" in tested) break;
  if ("why" in tested.method && tested.method.why === "time" && ++slow === ENOUGH) break;
}
