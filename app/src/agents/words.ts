/** What the Working screen says: who works, one number, and one sentence. */
import { isOver, type Seen } from "./follow.ts";
import { type Agent, AGENTS, type Run } from "./server.ts";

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

/** "waited" is how many seconds the server has been away. */
export function wordsFor({ run, away, problem }: Seen, online: boolean, waited: number): Words {
  if (problem) return { title: "That didn’t work", line: problem, tone: "low" };
  if (run && isOver(run)) {
    if (run.stage === "stopped") return { title: "Stopped", line: run.reason, tone: "low" };
    const many = run.approaches.length;
    return { title: "Done", number: many, unit: many === 1 ? "approach" : "approaches", line: "Now watch how they work.", tone: "found" };
  }
  if (away && !online) return { title: "No internet", line: run ? "Nothing is lost. It goes on once you’re back." : "It starts once you’re back.", tone: "low" };
  if (away) return { title: "Waking up", number: waited, unit: waited === 1 ? "second" : "seconds", line: away.says ?? "About a minute.", tone: "search" };
  if (!run) return { title: "Starting", line: "", tone: "search" };
  const title = run.agent ? NAMES[run.agent] : "Your check";
  return run.number === null ? { title, line: "", tone: "search" } : { title, number: run.number, unit: run.unit, line: run.says, tone: "search" };
}
