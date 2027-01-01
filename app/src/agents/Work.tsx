import { useEffect, useState } from "react";
import { goTo } from "../Link.tsx";
import { Icon } from "../look/Icon.tsx";
import { begin, type Kept, remember, remembered, type Seen, waitsUntil } from "./follow.ts";
import { AGENTS, agents, unfinished } from "./server.ts";
import { useRun } from "./useRun.ts";
import { stepsDone } from "./words.ts";
import "./agents.css";

/** The only concept that the stand-ins know. From Day 34 on, you type one here. */
const CONCEPT = "Shortest route";

function howFar({ run, away }: Seen): string {
  if (run?.stage === "ready") return "Ready";
  if (run?.stage === "stopped") return "Stopped";
  if (away) return "Waking up";
  if (waitsUntil(run, Date.now())) return "Waiting";
  return run ? `Step ${Math.min(AGENTS.length, stepsDone(run) + 1)} of ${AGENTS.length}` : "Opening";
}

/** Near the thumb on the start page: a new run, or the one that isn't finished, also if it was begun hours ago or elsewhere. */
export function Work() {
  const [kept, setKept] = useState<Kept | undefined>(remembered);
  const { seen } = useRun(kept?.id);
  useEffect(() => {
    if (kept) return undefined;
    let wanted = true;
    const find = async () => {
      const found = await unfinished();
      const [first] = found.ok ? found.value : [];
      if (!wanted || !first || remembered()) return;
      const run = { id: first.id, concept: first.concept, there: true };
      remember(run);
      setKept(run);
    };
    if (agents()) void find();
    return () => {
      wanted = false;
    };
  }, [kept]);
  if (agents() === "") return null;
  // The server may not know it any more
  const now = seen.problem === undefined ? kept : undefined;
  return (
    <div className="dock">
      <button type="button" className="glass" onClick={() => goTo(now ? `/run/${now.id}` : begin(CONCEPT))}>
        {now ? (
          <>
            <b>{now.concept}</b>
            <span>{howFar(seen)}</span>
            <i>{AGENTS.map((agent, i) => <u key={agent} className={i < stepsDone(seen.run) ? "past" : ""} />)}</i>
          </>
        ) : (
          <>
            <b>Watch the agents work</b>
            <Icon of="play" />
          </>
        )}
      </button>
    </div>
  );
}
