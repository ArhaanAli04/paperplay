import { useEffect, useState } from "react";
import type { Shown } from "../../../player/layout/arrange.ts";
import { type Made, made, records } from "./made.ts";
import type { Run } from "./server.ts";

/** Milliseconds before a question that got no answer is asked again, and how often. */
const [AGAIN, TIMES] = [3000, 3];

/** Is there a drawing by now, or soon? */
const isDrawn = ({ stage, redraw }: Run) => ["drawing", "reviewing", "ready"].includes(stage) || redraw;

export interface Known {
  made?: Made | undefined;
  /** What the pictures are drawn from. It's large and never changes, so it's asked for once. */
  shown?: Shown[] | undefined;
  /** It was asked for, and may still come. */
  pending: boolean;
}

/** Everything behind a run. It's asked for again only when something in the run has changed. */
export function useMade(run: Run | undefined): Known {
  const [known, setKnown] = useState<Known>({ pending: true });
  const key = run && JSON.stringify([run.id, run.stage, run.cost.requests, run.approaches.map(({ name, code, attempt, state }) => [name, code.length, attempt, state === "testing" ? "written" : state]), run.stage === "drawing" && run.number]);
  const id = run?.id;
  const drawn = run !== undefined && isDrawn(run);

  useEffect(() => {
    if (!id || !key) return undefined;
    let [wanted, left] = [true, TIMES];
    let next: ReturnType<typeof setTimeout> | undefined;
    const ask = async () => {
      const said = await made(id);
      if (!wanted) return;
      left -= 1;
      if (said.ok) setKnown((old) => ({ ...old, made: said.value, pending: false }));
      else if (left > 0 && said.why === "away") next = setTimeout(() => void ask(), AGAIN);
      else setKnown((old) => ({ ...old, pending: false }));
    };
    void ask();
    return () => {
      wanted = false;
      clearTimeout(next);
    };
  }, [id, key]);
  useEffect(() => {
    if (!id || !drawn) return undefined;
    let wanted = true;
    void records(id).then((said) => wanted && said.ok && setKnown((old) => ({ ...old, shown: said.value })));
    return () => {
      wanted = false;
    };
  }, [id, drawn]);
  return known;
}
