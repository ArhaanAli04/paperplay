/** What the AI models cost, and what the owner allows: looked up and changed at the agent server. */
import { AGAIN, SLOW } from "../agents/follow.ts";
import { call } from "../agents/server.ts";
import { rupees, timeOf } from "../agents/words.ts";

export interface Costs {
  /** Free requests left today. Nothing if nobody knows. */
  free: number | null;
  free_a_day: number;
  /** When all of them are there again. */
  free_again: string;
  /** What Claude Haiku has cost this month. */
  rupees: number;
  rupees_a_month: number | null;
  paid: boolean;
  /** Does the server have the key for it? */
  haiku: boolean;
}
export type Wanted = Pick<Costs, "paid" | "rupees_a_month">;

const isCosts = (one: unknown): one is Costs =>
  typeof one === "object" && one !== null && "free" in one && "free_again" in one && "rupees" in one && typeof one.rupees === "number" && "rupees_a_month" in one && "paid" in one && typeof one.paid === "boolean";
const read = (said: unknown) => (isCosts(said) ? said : undefined);

/** The limits to choose from, in rupees a month. The server takes none above the last one. */
const LIMITS = [10, 25, 50, 75, 100, 150, 200, 300, 400, 500];
/** The next limit up or down. Nothing if there is none. */
export const nextLimit = (now: number | null, up: boolean): number | undefined =>
  up ? LIMITS.find((one) => one > (now ?? 0)) : LIMITS.findLast((one) => now !== null && one < now);

/** One sentence on the free models. */
export const freeSays = ({ free, free_a_day, free_again }: Costs): string =>
  free === null ? "OpenRouter doesn’t say right now." : free === free_a_day ? "None used yet." : `All ${free_a_day} are back at ${timeOf(Date.parse(free_again))}.`;

/** One sentence on Haiku. */
export function haikuSays({ haiku, paid, rupees: spent, rupees_a_month: limit }: Costs): string {
  if (!haiku) return "Its key isn’t on the server yet.";
  if (!paid || limit === null) return "Paid use is off, so it can’t cost anything.";
  const left = Math.round((limit - spent) * 100) / 100;
  return left > 0 ? `${rupees(left)} left of your ${rupees(limit)}.` : "Your limit is reached. It can help again next month.";
}

/** What the screen knows right now. */
export interface Shown {
  costs?: Costs;
  /** Chosen on the screen, and on its way to the server. */
  wanted?: Wanted;
  /** The server sleeps, starts, or can't be reached. */
  away?: true;
  /** Why the last change didn't count. */
  refused?: string;
}

/** Keeps the screen up to date until "end" is called. What the server has confirmed counts, and nothing else. */
export function watchCosts(tell: (shown: Shown) => void): { end: () => void; change: (wanted: Wanted) => void } {
  let shown: Shown = {};
  let [ended, busy] = [false, false];
  let wanted: Wanted | undefined;
  let next: ReturnType<typeof setTimeout> | undefined;
  const say = (now: Shown) => {
    shown = now;
    if (!ended) tell(now);
  };

  async function step(): Promise<void> {
    if (ended || busy || document.hidden) return;
    busy = true;
    clearTimeout(next);
    // A quick hand changes it several times, and only the last choice has to arrive
    const sent = wanted;
    const slow = setTimeout(() => say({ ...shown, away: true }), SLOW);
    const said = await (sent ? call("/costs", read, sent) : call("/costs", read));
    clearTimeout(slow);
    busy = false;
    if (ended) return;
    const newer = wanted !== sent;
    if (said.ok) {
      if (!newer) wanted = undefined;
      say({ costs: said.value, ...(wanted && { wanted }), ...(!sent && shown.refused && { refused: shown.refused }) });
      if (newer) void step();
      return;
    }
    if (said.why !== "away") {
      wanted = undefined;
      say({ ...(shown.costs && { costs: shown.costs }), refused: said.says });
      return;
    }
    say({ ...shown, away: true });
    next = setTimeout(() => void step(), AGAIN);
  }
  const back = () => void step();
  document.addEventListener("visibilitychange", back);
  void step();
  return {
    end: () => {
      ended = true;
      clearTimeout(next);
      document.removeEventListener("visibilitychange", back);
    },
    change: (now) => {
      wanted = now;
      say({ ...(shown.costs && { costs: shown.costs }), ...(shown.away && { away: true }), wanted: now });
      void step();
    },
  };
}
