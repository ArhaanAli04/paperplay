/** What the Working screen says: who works, one number, and one sentence. */
import { isOver, type Seen, waitsUntil } from "./follow.ts";
import { type Agent, AGENTS, type Approach, type Cost, type Run } from "./server.ts";

export const NAMES: Record<Agent, string> = { finder: "Finder", decider: "Decider", builders: "Builders", checker: "Checker", artist: "Artist", reviewer: "Reviewer" };

export interface Words {
  title: string;
  number?: number;
  unit?: string;
  line: string;
  /** It works, it's found, or it stands still. */
  tone: "search" | "found" | "low";
}

/** How many of the six are done. While the owner chooses, the Decider is done and the Builders haven't begun. */
export function stepsDone(run: Run | undefined): number {
  if (!run) return 0;
  if (run.stage === "ready") return AGENTS.length;
  if (run.stage === "waiting_for_you") return AGENTS.indexOf("builders");
  return run.agent ? AGENTS.indexOf(run.agent) : 0;
}

const HOW_MANY = ["the drawing", "both drawings", "all three drawings"];
/** What the "Stopped" screen says if the code is right and no drawing was. Otherwise the reason of the run says enough. */
export function sentBackSays(rejected: number, looked: number): string | undefined {
  return looked > 0 && rejected === looked ? `The Reviewer sent back ${HOW_MANY[looked - 1] ?? `all ${looked} drawings`}.` : undefined;
}

const TRIES = ["First", "Second", "Third"];

/** What stands under the name of an approach while it's written and tested. */
export function tryOf({ state, attempt }: Approach): string {
  const nth = TRIES[attempt - 1] ?? `${attempt}th`;
  if (state === "waiting") return "";
  if (state === "dropped") return "Out";
  if (state === "failed") return `${nth} try failed`;
  if (state === "passed") return attempt > 1 ? `Right, ${nth.toLowerCase()} try` : "Right";
  return `${nth} try`;
}

/** Who had to leave the run, and why. Empty if everybody is still in it. */
export const leftOut = ({ approaches }: Run): string =>
  approaches
    .filter(({ dropped }) => dropped)
    .map(({ name, dropped }) => `${name} is out. ${dropped}`)
    .join(" ");

const clock = new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" });
/** An hour of the day where the owner is, such as "5:30 AM". Its two halves stay on one line. */
export const timeOf = (at: number): string => clock.format(at).replaceAll(/\s/gu, "\u00A0");

const money = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
const exact = new Intl.NumberFormat("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const rupees = (amount: number): string => `₹${(Number.isInteger(amount) ? money : exact).format(amount)}`;

/** Did Claude Haiku help, and what did it cost? Nothing, if no model was asked. */
export function costSays({ requests, paid, rupees: amount }: Cost): string {
  if (requests === 0) return "";
  return paid > 0 ? `Claude Haiku helped. ${amount > 0 ? rupees(amount) : "Less than ₹0.01"}` : "Free models only. ₹0";
}

/** "waited" is how many seconds the server has been away. */
export function wordsFor({ run, away, problem }: Seen, online: boolean, waited: number, now = Date.now()): Words {
  if (problem) return { title: "That didn’t work", line: problem, tone: "low" };
  if (run && isOver(run)) {
    if (run.stage === "stopped") return { title: "Stopped", line: run.reason, tone: "low" };
    const many = run.approaches.filter(({ dropped }) => !dropped).length;
    const line = leftOut(run) || (many === 1 ? "Now watch how it works." : "Now watch how they work.");
    return { title: "Done", number: many, unit: many === 1 ? "approach" : "approaches", line, tone: "found" };
  }
  if (away && !online) return { title: "No internet", line: run ? "Nothing is lost. It goes on once you’re back." : "It starts once you’re back.", tone: "low" };
  if (away) return { title: "Waking up", number: waited, unit: waited === 1 ? "second" : "seconds", line: away.says ?? "About a minute.", tone: "search" };
  if (!run) return { title: "Starting", line: "", tone: "search" };
  const until = waitsUntil(run, now);
  if (until !== undefined) {
    const minutes = Math.ceil((until - now) / 60_000);
    const [number, unit] = minutes > 90 ? [Math.round(minutes / 60), "hours to go"] : [minutes, minutes === 1 ? "minute to go" : "minutes to go"];
    return { title: "Waiting", number, unit, line: `Today’s free requests are used up. Open this again after ${timeOf(until)}.`, tone: "low" };
  }
  const title = run.agent ? NAMES[run.agent] : "Your check";
  return run.number === null ? { title, line: "", tone: "search" } : { title, number: run.number, unit: run.unit, line: run.says, tone: "search" };
}
