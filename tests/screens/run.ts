import type { Page } from "@playwright/test";
import type { Run, Stage } from "../../app/src/agents/server.ts";
import { OPEN, STAGES } from "../copy/agents.ts";

export const ID = "0c5b6f0e-0d7c-4a8e-9f0a-111111111111";
const AGENTS = "http://127.0.0.1:4176";

/** From now on, the agent server says the same for every question: a run at this stage, or nothing at all. */
export async function stands(page: Page, stage: Stage | "away", changes: Partial<Run> = {}): Promise<void> {
  await page.unroute(`${AGENTS}/**`);
  const answer = STAGES.find((one) => one.stage === (stage === "stopped" ? "building" : stage));
  const run = { id: ID, ...answer, ...(stage === "stopped" && { stage, agent: null, number: null, reason: "You cancelled it." }), ...changes };
  await page.route(`${AGENTS}/**`, (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: OPEN });
    if (stage === "away") return route.abort();
    return route.fulfill({ headers: OPEN, json: route.request().url().endsWith("/runs") && route.request().method() === "GET" ? [run] : run });
  });
}
