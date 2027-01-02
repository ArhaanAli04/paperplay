/** What the app asks the agent server: start a run, look how far it is, stop it, try its drawing again, and list the unfinished ones. */
import { ask } from "../login/ask.ts";

/** The six agents in the order in which they work. */
export const AGENTS = ["finder", "decider", "builders", "checker", "artist", "reviewer"] as const;
export type Agent = (typeof AGENTS)[number];
const STAGES = ["finding", "deciding", "waiting_for_you", "building", "checking", "drawing", "reviewing", "ready", "stopped"] as const;
export type Stage = (typeof STAGES)[number];

/** An approach with the newest version of its code. "written" means that nobody has tested it yet. */
export interface Approach {
  name: string;
  code: string;
  /** Which try is being written or tested, from 1 to 3. */
  attempt: number;
  state: "waiting" | "writing" | "written" | "testing" | "passed" | "failed" | "dropped";
  /** How many examples this code was tested with so far. */
  tested: number;
  /** Why it's out of the run. Empty while it's in. */
  dropped: string;
}

/** What something needed from the AI models. "paid" is how many of the requests went to Claude Haiku. */
export interface Cost {
  requests: number;
  paid: number;
  rupees: number;
}

/** A run as the server shows it. */
export interface Run {
  id: string;
  concept: string;
  stage: Stage;
  /** Who works on it now. */
  agent: Agent | null;
  /** Why it stopped, and only then. */
  reason: string;
  number: number | null;
  unit: string;
  says: string;
  approaches: Approach[];
  /** The finished visual, once it's ready. */
  visual: string | null;
  /** It stopped, but its code is tested and right. So only the drawing has to be made again. */
  redraw: boolean;
  /** Until when it waits, because the free requests of the day are used up and paid use is off. */
  waits_until: string | null;
  cost: Cost;
}

/**
 * "away" is a server that sleeps, starts or can't be reached, so asking again helps. With "says", it told us more.
 * Nothing helps against the others.
 */
export type Said<T> = { ok: true; value: T } | { ok: false; why: "away"; says?: string } | { ok: false; why: "missing" | "refused"; says: string };

/** The free server needs about a minute to wake up, and the question waits for it. In milliseconds. */
const LONGEST = 90_000;

/** Where the agent server is. The build gets it from a setting. Without one, the app shows nothing about agents. */
export function agents(): string {
  const address: unknown = import.meta.env["VITE_AGENTS_ADDRESS"];
  return typeof address === "string" ? address : "";
}

const isRun = (one: unknown): one is Run =>
  typeof one === "object" && one !== null && "id" in one && "concept" in one && "stage" in one && STAGES.some((stage) => stage === one.stage) && "approaches" in one && Array.isArray(one.approaches) && "cost" in one;
const isShort = (one: unknown): one is Pick<Run, "id" | "concept"> => typeof one === "object" && one !== null && "id" in one && "concept" in one;

/** Asks the agent server. "read" takes what it needs from the answer, or nothing if it's not what it should be. */
export async function call<T>(path: string, read: (said: unknown) => T | undefined, body?: object): Promise<Said<T>> {
  const how = body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {};
  const answer = await ask(`${agents()}${path}`, { ...how, signal: AbortSignal.timeout(LONGEST) });
  const said: unknown = await answer?.json().catch(() => undefined);
  const value = answer?.ok ? read(said) : undefined;
  if (value !== undefined) return { ok: true, value };
  // Only our own server explains itself like this. Whatever stands in front of it while it sleeps doesn't
  const says = typeof said === "object" && said && "problem" in said ? String(said.problem) : undefined;
  if (!answer || says === undefined) return { ok: false, why: "away" };
  if (answer.status >= 500) return { ok: false, why: "away", says };
  return { ok: false, why: answer.status === 404 ? "missing" : "refused", says };
}
const run = (said: unknown) => (isRun(said) ? said : undefined);

export const start = (id: string, concept: string) => call("/runs", run, { id, concept });
export const look = (id: string) => call(`/runs/${id}`, run);
export const cancel = (id: string) => call(`/runs/${id}/cancel`, run, {});
/** Keeps the tested code, and gives the drawing three more tries. */
export const redraw = (id: string) => call(`/runs/${id}/redraw`, run, {});
export const unfinished = () => call("/runs", (said) => (Array.isArray(said) && said.every(isShort) ? said : undefined));
