/**
 * How a run was made, for the tests of the screens: with made.json, which agents/tests/test_run.py compares with the real
 * server. It only says what the run knows at that moment.
 */
import { readFileSync } from "node:fs";
import type { Drawing, Fault, Made, Try } from "../../app/src/agents/made.ts";
import type { Approach, Run } from "../../app/src/agents/server.ts";

const read = (name: string) => readFileSync(new URL(name, import.meta.url), "utf8");
const known = (name: string) => read(`../known-concepts/route/${name}`);

/** The code behind a name in the saved answers. A mistake is planted in the first one of A*, as the stand-ins do it. */
export function codeOf(name: string): string {
  const [file = "", mistake] = name.split(",");
  const right = "fScore[neighbor] = tentativeG + h(neighbor);";
  return mistake ? known(file).replace(right, `if (!(neighbor in fScore)) ${right}`) : known(file);
}

const said: Made = JSON.parse(read("made.json"));
const PLAN = JSON.parse(known("plan.json"));
const TRIES: Try[] = said.tries.map((one) => ({ ...one, code: codeOf(one.code) }));
export const RECORDS = [["A*", "a-star"], ["Dijkstra", "dijkstra"]].map(([name, file]) => ({ name, record: JSON.parse(known(`${file}.record.json`)) }));

const fault = (says: string, by: Fault["by"], more: Partial<Fault> = {}): Fault => ({ says, by, expected: "", got: "", wrong: [], ...more });
/** Three plans that can be drawn and that nobody would understand. What is said about them is made up for the tests. */
export const UNCLEAR_DRAWINGS: Drawing[] = [
  { plan: { ...PLAN, parts: PLAN.parts.map((part: object) => ({ ...part, label: undefined })) }, fault: fault("I can’t tell where it starts or ends.", "look") },
  { plan: { ...PLAN, looks: { ...PLAN.looks, finish: [{ part: "place-*", colour: "rejected" }] } }, fault: fault("It looks at places, but finds no route.", "look") },
  { plan: { ...PLAN, number: { from: "count", one: "place left", many: "places left" } }, fault: fault("It says “places left”, and counts up.", "look") },
].map(({ plan, fault: wrong }, i) => ({ plan, fault: wrong, number: i + 1, passed: false, about: "", old: false }));

/** One version of an approach that the saved run doesn't have. */
const other = ({ name, code, attempt, state, tested }: Approach): Try => ({
  slug: TRIES.find((one) => one.name === name)?.slug ?? name.toLowerCase().replaceAll(/[^a-z]+/g, "-").replaceAll(/^-|-$/g, ""),
  name,
  number: attempt,
  code,
  tested,
  passed: state === "passed" ? true : state === "failed" ? false : null,
  fault: state === "failed" ? fault("No other route is shorter.", "", { expected: "89.2", got: "149.60000000000002", wrong: [7, 11, 12, 30, 52] }) : null,
});

/** What the server would say about a run that looks like this. "drawings" are the ones that nobody understood. */
export function madeOf(run: Pick<Run, "stage"> & { approaches: readonly Approach[] }, drawings: Drawing[] = []): Made {
  const tries = run.approaches.flatMap((approach) => {
    if (!approach.code) return [];
    // Until the next version is there, the last one is the newest
    const newest = approach.attempt - (approach.state === "writing" ? 1 : 0);
    const saved = TRIES.filter((one) => one.name === approach.name && one.number <= newest);
    if (approach.state === "writing" && saved.length > 0) return saved;
    const last = saved.at(-1);
    if (last?.code !== approach.code || (approach.tested > 0 && last.tested !== approach.tested)) return [...saved.slice(0, -1), other(approach)];
    return approach.tested > 0 ? saved : [...saved.slice(0, -1), { ...last, tested: 0, passed: null, fault: null }];
  });
  const drawn = ["drawing", "reviewing", "ready"].includes(run.stage);
  const last = said.drawings[0];
  const good: Drawing[] = drawn && last ? [{ ...last, plan: PLAN, number: drawings.length + 1, passed: run.stage === "ready" ? true : null }] : [];
  return { ...said, tries: tries.toSorted((a, b) => a.number - b.number || a.slug.localeCompare(b.slug)), drawings: [...drawings, ...good] };
}
