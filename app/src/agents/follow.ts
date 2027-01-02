/** Follows a run: asks the agent server every few seconds, also after the app was closed or the server slept. */
import { current, listen } from "../login/session.ts";
import * as server from "./server.ts";
import type { Run, Said } from "./server.ts";

/** In milliseconds: between two questions, before a server that didn't answer is asked again, and until a slow answer is mentioned. */
export const [EVERY, AGAIN, SLOW] = [2500, 4000, 3500];
/** While it waits for the free requests of the next day, nothing happens that anybody has to see at once. */
const WAITING = 60_000;

/** The run that this device has started or found last. So its page opens at once, and a start that got lost is repeated. */
export interface Kept {
  id: string;
  concept: string;
  /** Does the server know about it? */
  there: boolean;
}
const KEPT = "run";
let kept: Kept | undefined;

export function remembered(): Kept | undefined {
  try {
    const said: unknown = JSON.parse(localStorage.getItem(KEPT) ?? "null");
    if (typeof said === "object" && said && "id" in said && "concept" in said) return { id: String(said.id), concept: String(said.concept), there: "there" in said && said.there === true };
  } catch {
    // Then it's only in memory
  }
  return kept;
}
export function remember(run: Kept | undefined): void {
  kept = run;
  try {
    if (run) localStorage.setItem(KEPT, JSON.stringify(run));
    else localStorage.removeItem(KEPT);
  } catch {
    // A browser may refuse to remember anything
  }
}
// Whoever signs out takes it along
listen(() => {
  if (current().state === "out") remember(undefined);
});

/** The address of a new run. Its page starts it, as often as it takes. */
export function begin(concept: string): string {
  const id = crypto.randomUUID();
  remember({ id, concept, there: false });
  return `/run/${id}`;
}

export const isOver = ({ stage }: Run) => stage === "ready" || stage === "stopped";

/** Until when it waits for free requests, in milliseconds since 1970. Nothing if it doesn't, or not any more. */
export function waitsUntil(run: Run | undefined, now: number): number | undefined {
  if (!run?.waits_until || isOver(run)) return undefined;
  const until = Date.parse(run.waits_until);
  return until > now ? until : undefined;
}

/** What is known about a run right now. */
export interface Seen {
  run?: Run;
  /** The server sleeps, starts, or can't be reached. What it said about that, if it did. */
  away?: { says?: string };
  /** It won't help to ask again. */
  problem?: string;
}

export interface Followed {
  end: () => void;
  cancel: () => Promise<void>;
  /** "Try the drawing again". From then on, it tells what's new once more. */
  redraw: () => Promise<void>;
}

/** Tells everything new about a run, until it's over or "end" is called. Nobody is asked while the app isn't to be seen. */
export function follow(id: string, tell: (seen: Seen) => void): Followed {
  let seen: Seen = {};
  // "gone" is when nobody wants to hear about it any more, and "ended" also when there's nothing new to come
  let [gone, ended, asking, failed] = [false, false, false, 0];
  let next: ReturnType<typeof setTimeout> | undefined;
  const say = (now: Seen) => {
    seen = now;
    if (!ended) tell(now);
  };

  /** True, if it's worth asking again. */
  function take(said: Said<Run>): boolean {
    if (said.ok) {
      failed = 0;
      // Another run may have become the one to remember meanwhile
      if (remembered()?.id === id) remember({ id, concept: said.value.concept, there: true });
      say({ run: said.value });
      return !isOver(said.value);
    }
    if (said.why === "away") {
      failed += 1;
      // One lost answer in the middle is nothing to worry anybody about
      if (!seen.run || failed > 1) say({ ...seen, away: said.says ? { says: said.says } : {} });
      return true;
    }
    if (remembered()?.id === id) remember(undefined);
    say({ problem: said.says });
    return false;
  }
  async function step(): Promise<void> {
    if (ended || asking || document.hidden) return;
    asking = true;
    const slow = setTimeout(() => say({ ...seen, away: seen.away ?? {} }), SLOW);
    const mine = remembered();
    const said = await (mine?.id === id && !mine.there ? server.start(id, mine.concept) : server.look(id));
    clearTimeout(slow);
    asking = false;
    // Signed out, or over for another reason
    if (ended || current().state !== "in") return;
    if (take(said)) next = setTimeout(() => void step(), said.ok ? (waitsUntil(said.value, Date.now()) ? WAITING : EVERY) : AGAIN);
    else end();
  }
  const back = () => {
    if (document.hidden) return;
    clearTimeout(next);
    void step();
  };
  function end(): void {
    ended = true;
    clearTimeout(next);
    document.removeEventListener("visibilitychange", back);
  }
  function awake(): void {
    ended = false;
    document.addEventListener("visibilitychange", back);
  }
  awake();
  void step();
  return {
    end: () => {
      gone = true;
      end();
    },
    cancel: async () => {
      const said = await server.cancel(id);
      if (ended) return;
      if (!take(said)) end();
    },
    redraw: async () => {
      if (gone || !ended || asking) return;
      asking = true;
      awake();
      // The server may have gone to sleep since the run stopped
      const slow = setTimeout(() => say({ ...seen, away: {} }), SLOW);
      const said = await server.redraw(id);
      clearTimeout(slow);
      asking = false;
      if (gone || current().state !== "in") return;
      if (said.ok) remember({ id, concept: said.value.concept, there: true });
      if (take(said)) next = setTimeout(() => void step(), said.ok ? EVERY : AGAIN);
      else end();
    },
  };
}
