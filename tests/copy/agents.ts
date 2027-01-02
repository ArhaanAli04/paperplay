/**
 * Stands in for the agent server in the tests of the screens. It plays a run with the answers in stages.json, which
 * agents/tests/test_run.py compares with those of the real server.
 *   node tests/copy/agents.ts [port] [seconds for each stage]
 */
import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { firstVisuals } from "../../app/first-visuals.ts";
import type { Run } from "../../app/src/agents/server.ts";
import { money } from "./costs.ts";
import { codeOf, madeOf, RECORDS, UNCLEAR_DRAWINGS } from "./made.ts";

const VISUAL = firstVisuals().find(({ id }) => id === "route");
const read = (name: string) => readFileSync(new URL(name, import.meta.url), "utf8");
type Answer = Omit<Run, "id">;

/** With this concept, the first drawing plans are all unclear, and "Try the drawing again" finds a good one. */
export const UNCLEAR = "An unclear drawing";
export const NO_PICTURE = "The code is tested and right, but nobody found a picture that shows it clearly.";

/**
 * What the server says at each stage, with the code of the approaches in it. The Builders and the Checker come twice,
 * because the first code of A* is wrong.
 */
const said: Answer[] = JSON.parse(read("stages.json"));
for (const one of said.flatMap(({ approaches }) => approaches)) one.code &&= codeOf(one.code);
export const STAGES = said;
export const OPEN = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "GET, POST, DELETE" };

if (import.meta.main) {
  const [port = 4176, pace = 1.1] = process.argv.slice(2).map(Number);
  const costs = money();
  const begun = new Map<string, { at: number; cancelled?: true; concept?: string; unclear?: boolean; again?: true }>();
  async function play(asked: IncomingMessage, answer: ServerResponse): Promise<unknown> {
    const say = (status: number, body: object) => answer.writeHead(status, { ...OPEN, "Content-Type": "application/json" }).end(JSON.stringify(body));
    const [, where = "", id = "", what] = (asked.url ?? "").split("/");
    if (asked.method === "OPTIONS") return answer.writeHead(204, OPEN).end();
    if (where === "health") return say(200, { status: "ok" });
    if (!asked.headers.authorization) return say(401, { problem: "Sign in first." });
    const sent = async () => {
      const parts: Uint8Array[] = [];
      for await (const part of asked) parts.push(part);
      return JSON.parse(Buffer.concat(parts).toString());
    };
    // Every run here makes the same visual, which is in the app's store already. So nothing is new
    if (where === "visuals") return VISUAL && id === VISUAL.id ? say(200, VISUAL) : id ? say(404, { problem: "There's no such visual." }) : say(200, []);
    if (where === "costs") {
      const [status, body] = asked.method === "POST" ? costs.change(await sent()) : ([200, costs.now()] as const);
      return say(status, body);
    }
    if (asked.method === "POST" && !id) {
      const wanted: { id: string; concept: string } = await sent();
      if (!begun.has(wanted.id)) begun.set(wanted.id, { at: Date.now(), concept: wanted.concept, unclear: wanted.concept === UNCLEAR });
      return say(200, { id: wanted.id, ...STAGES[0] });
    }
    // The tests run side by side, so one of them doesn't hear of another one's run
    if (!id) return say(200, []);
    const run = begun.get(id);
    if (!run) return say(404, { problem: "There's no such run." });
    if (what === "cancel") run.cancelled = true;
    const drawing = STAGES.findIndex(({ stage }) => stage === "drawing");
    if (what === "redraw") Object.assign(run, { unclear: false, again: true, at: Date.now() - drawing * pace * 1000 });
    const which = Math.min(STAGES.length - 1, Math.floor((Date.now() - run.at) / 1000 / pace));
    const at = STAGES[which];
    if (!at) throw new Error("stages.json is empty.");
    const now = { ...at, concept: run.concept };
    if (what === "records") return say(200, RECORDS);
    if (what === "made") {
      // The unclear ones come one after the other, and stay in sight after "Try the drawing again"
      if (run.again) return say(200, madeOf(now, UNCLEAR_DRAWINGS.map((one) => ({ ...one, old: true }))));
      return say(200, run.unclear && which > drawing ? { ...madeOf(now), drawings: UNCLEAR_DRAWINGS } : madeOf(now));
    }
    if (run.unclear && which > drawing) return say(200, { id, ...now, stage: "stopped", agent: null, reason: NO_PICTURE, visual: null, redraw: true });
    return say(200, { id, ...now, ...(run.cancelled && { stage: "stopped", agent: null, reason: "You cancelled it.", visual: null }) });
  }
  createServer((asked, answer) => void play(asked, answer).catch(() => answer.writeHead(500).end())).listen(port, "127.0.0.1");
}
