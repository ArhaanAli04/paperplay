import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import type { Made } from "../../app/src/agents/made.ts";
import type { Approach, Run, Stage } from "../../app/src/agents/server.ts";
import { NO_PICTURE, OPEN, STAGES } from "../copy/agents.ts";
import { codeOf, madeOf, RECORDS, UNCLEAR_DRAWINGS } from "../copy/made.ts";

export const ID = "0c5b6f0e-0d7c-4a8e-9f0a-111111111111";
const AGENTS = "http://127.0.0.1:4176";

const known = (name: string) => readFileSync(new URL(`../known-concepts/${name}.js`, import.meta.url), "utf8");
const [aStar, dijkstra, oldest, unused] = ["route/a-star", "route/dijkstra", "cache/first-in", "cache/least-used"].map(known);
const made = (name: string, code = "", more: Partial<Approach> = {}): Approach => ({ name, code, attempt: 1, state: "passed", tested: 101, dropped: "", ...more });
const OUT = { state: "dropped", attempt: 3, dropped: "It was wrong three times in a row." } as const;

/** Moments that the saved answers don't have, because the stand-ins are too quick or too few. */
export const MOMENTS = {
  second: ["building", { number: 69, says: "A*: second try.", approaches: [made("A*", codeOf("a-star.js, with its mistake"), { state: "writing", attempt: 2, tested: 0 }), made("Dijkstra", dijkstra, { tested: 13 })] }],
  // The second version is written, and shows what it changed
  changed: ["building", { number: 175, says: "A*: second try, now without the mistake.", approaches: [made("A*", aStar, { state: "written", attempt: 2, tested: 0 }), made("Dijkstra", dijkstra, { tested: 13 })] }],
  four: ["building", { number: 240, says: "Each writes one approach from its paper.", approaches: [made("First in, first out", oldest, { state: "written" }), made("Least recently used", "", { state: "writing" }), made("Dijkstra", dijkstra, { state: "written" }), made("A*", aStar, { state: "written" })] }],
  tested: [
    "checking",
    {
      number: 218,
      says: "A* broke a rule: “No other route is shorter.”",
      approaches: [made("First in, first out", oldest, { attempt: 2 }), made("Least recently used", unused, { state: "dropped", attempt: 3, dropped: OUT.dropped }), made("Dijkstra", dijkstra, { state: "testing", tested: 64 }), made("A*", aStar, { state: "failed", tested: 53, attempt: 2 })],
    },
  ],
  left: ["drawing", { approaches: [made("A*", aStar, OUT), made("Dijkstra", dijkstra)] }],
  unclear: ["stopped", { reason: NO_PICTURE, redraw: true, approaches: [made("A*", aStar), made("Dijkstra", dijkstra)] }],
  costly: ["ready", { cost: { requests: 11, paid: 2, rupees: 4.79 } }],
  explained: ["ready", { approaches: [made("A*", aStar, OUT), made("Dijkstra", dijkstra)] }],
} as const satisfies Record<string, [Stage, Partial<Run>]>;

/** The free requests are used up, and the next ones come at midnight in London, as on the real server. */
export function waiting(): [Stage, Partial<Run>] {
  const again = new Date();
  again.setUTCHours(24, 0, 0, 0);
  return ["building", { waits_until: again.toISOString() }];
}

/** From now on, the agent server says the same for every question: a run at this stage, or nothing at all. */
export async function stands(page: Page, stage: Stage | "away", changes: Omit<Partial<Run>, "approaches"> & { approaches?: readonly Approach[] } = {}, more: Partial<Made> = {}): Promise<void> {
  await page.unroute(`${AGENTS}/**`);
  const answer = STAGES.find((one) => one.stage === (stage === "stopped" ? "building" : stage)) ?? STAGES[0];
  if (!answer) throw new Error("stages.json is empty.");
  const run = { id: ID, ...answer, ...(stage === "stopped" && { stage, agent: null, number: null, reason: "You cancelled it." }), ...changes };
  await page.route(`${AGENTS}/**`, (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: OPEN });
    if (stage === "away") return route.abort();
    const address = route.request().url();
    // The visuals of these tests are all in the store
    if (address.endsWith("/visuals")) return route.fulfill({ headers: OPEN, json: [] });
    if (address.includes("/visuals/")) return route.fulfill({ status: 404, headers: OPEN, json: { problem: "There's no such visual." } });
    // Everything else that the page asks for belongs to the same run
    const behind = { ...madeOf(run), ...more, ...(run.redraw && { drawings: UNCLEAR_DRAWINGS }) };
    const json = address.endsWith("/made") ? behind : address.endsWith("/records") ? RECORDS.filter(({ name }) => run.approaches.some((one) => one.name === name && !one.dropped)) : address.endsWith("/runs") && route.request().method() === "GET" ? [run] : run;
    return route.fulfill({ headers: OPEN, json });
  });
}
