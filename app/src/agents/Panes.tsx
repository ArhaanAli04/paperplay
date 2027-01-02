import { Code } from "./Code.tsx";
import { changes, type Row, rowsOf } from "./diff.ts";
import type { Made } from "./made.ts";
import type { Approach, Run } from "./server.ts";
import { tryOf } from "./words.ts";

/** So many rows around a change say where it is. */
const NEAR = 6;
/** Nothing is there yet, and somebody is about to write it. */
const EMPTY: Row[] = [{ text: "", n: 1, how: "" }];

function Pane({ approach, made, again }: { approach: Approach; made: Made | undefined; again: boolean }) {
  const { name, code, attempt, state } = approach;
  const version = (number: number) => made?.tries.find((one) => one.name === name && one.number === number);
  // While the others go on, whoever is right or out only keeps the name
  const small = (again && state === "passed") || state === "dropped";
  const fresh = state === "written" || state === "passed";
  const before = version(attempt - 1);
  // Until the next version is there, the code is still the last one
  const wrong = fresh ? undefined : version(state === "failed" ? attempt : attempt - 1)?.fault;
  const rows = !code ? EMPTY : fresh && before ? changes(before.code, code, NEAR) : rowsOf(code);
  return (
    <li className={`pane ${state}${small ? " brief" : ""}${code && !fresh ? " was" : ""}`}>
      <p>
        <b>{name}</b>
        <span>{tryOf(approach)}</span>
      </p>
      {!small && (
        <>
          {wrong?.says && <q>{wrong.wrong.length > 0 ? `Broke a rule: “${wrong.says}”` : wrong.says}</q>}
          <Code rows={rows} writes={fresh && !before} />
        </>
      )}
    </li>
  );
}

/** The Builders' code, with a pane for each approach. A second version shows what it changed. */
export function Panes({ run, made }: { run: Run; made: Made | undefined }) {
  const again = run.approaches.some(({ attempt }) => attempt > 1);
  const open = run.approaches.filter(({ state }) => !(again && state === "passed") && state !== "dropped").length;
  return (
    <ul className={`panes many-${run.approaches.length}${open === 1 && run.approaches.length > 1 ? " again" : ""}`} aria-label="The approaches">
      {run.approaches.toSorted((a, b) => (open === 1 ? Number(a.state !== "passed") - Number(b.state !== "passed") : 0)).map((approach) => (
        <Pane key={approach.name} approach={approach} made={made} again={again} />
      ))}
    </ul>
  );
}
