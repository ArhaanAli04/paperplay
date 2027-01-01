/**
 * Makes a whole run on the test copy, as the app does, and kills the agent server in the middle of it, the hard way:
 *   node tests/copy/run.ts <agent server> <sign-in> <container>
 * The first code of A* is wrong, so it also goes back to the Builder once. The run has to go on by itself once the server is back, and nothing of it may be lost or there twice.
 */
import { execFileSync } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";

const [agents = "", neon = "", container = ""] = process.argv.slice(2);
interface Run {
  stage: string;
  number: number | null;
  approaches: { name: string; code: string; attempt: number; state: string; tested: number }[];
  visual: string | null;
  reason: string;
}
const headers = { Authorization: `Bearer ${await (await fetch(`${neon}/token`)).text()}`, "Content-Type": "application/json" };
const ask = async (path: string, body?: object): Promise<Run> => {
  const answer = await fetch(`${agents}${path}`, { headers, ...(body && { method: "POST", body: JSON.stringify(body) }) });
  if (!answer.ok) throw new Error(`${path} answered ${answer.status}: ${await answer.text()}`);
  return answer.json();
};
const rows = (table: string) =>
  Number(execFileSync("docker", ["exec", `${container}-postgres`, "psql", "-U", "postgres", "-p", "5439", "-h", "127.0.0.1", "-tAc", `select count(*) from ${table}`], { encoding: "utf8" }));

const id = crypto.randomUUID();
const path = `/runs/${id}`;
const stages: string[] = [];
let [killed, last] = [0, ""];
const began = Date.now();
await ask("/runs", { id, concept: "Shortest route" });
for (;;) {
  if (Date.now() - began > 420_000) throw new Error(`It didn't end: ${stages.join(", ")}`);
  // While the server is away, there's no answer. The app waits then, and so does this
  const run = await ask(path).catch((trouble: unknown) => {
    if (!killed) throw trouble;
  });
  const now = run?.approaches.map(({ name, state, attempt }) => `${name} ${state} ${attempt}`).join(", ") ?? "";
  if (run && (run.stage !== stages.at(-1) || now !== last)) {
    if (run.stage !== stages.at(-1)) stages.push(run.stage);
    last = now;
    process.stdout.write(`${Math.round((Date.now() - began) / 1000)} s  ${run.stage}  ${now}\n`);
  }
  if (run?.stage === "building" && run.number && !killed) {
    killed = Date.now();
    execFileSync("docker", ["kill", "--signal", "KILL", container]);
    execFileSync("docker", ["start", container]);
    process.stdout.write("      killed, and started again\n");
  }
  if (run?.stage === "ready" || run?.stage === "stopped") {
    const seen = [stages.slice(stages.indexOf("building")).join(" "), run.visual, run.reason, run.approaches.length, killed > 0, rows("papers"), rows("approaches"), rows("attempts"), rows("checkpoints"), last];
    const wanted = ["building checking building checking drawing reviewing ready", "route", "", 2, true, 2, 2, 4, 0, "A* passed 2, Dijkstra passed 1"];
    if (JSON.stringify(seen) !== JSON.stringify(wanted)) throw new Error(`${JSON.stringify(seen)} instead of ${JSON.stringify(wanted)}`);
    break;
  }
  await wait(500);
}
process.stdout.write("the run went on after the server was killed\n");
