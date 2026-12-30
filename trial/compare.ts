/**
 * Writes trial/comparison.md from the saved runs:  node trial/compare.ts
 * To add a run, put its name into COMPARED. A test makes sure that the page fits the runs.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { concepts } from "./concepts/index.ts";
import type { Saved } from "./model.ts";
import type { State } from "./run.ts";

const JOBS = ["read", "write", "draw"] as const;
type Job = (typeof JOBS)[number];

/** For each time that a model did all three concepts: where its answers are. A concept or a job can come from another run. */
interface Time {
  name: string;
  run: string | null;
  except?: Record<string, string>;
  /** The try that was right by the corrected check, where the saved run still has the old verdict. */
  corrected?: Record<string, number>;
  /** Did the drawing make sense when it was looked at? No code can say that. */
  clear?: Record<string, string>;
}

const COMPARED: { model: string; id: string; times: Time[] }[] = [
  {
    model: "Nemotron 3 Ultra, free",
    id: "nvidia/nemotron-3-ultra-550b-a55b:free",
    times: [
      {
        name: "first time",
        run: "day04-free-2",
        except: { "birds/draw": "day04-free-3" },
        corrected: { reynolds: 2 },
        clear: { route: "no", "next-word": "yes", birds: "no" },
      },
      {
        name: "second time",
        run: "day05-free-1",
        except: { "birds/draw": "day05-free-2" },
        clear: { route: "yes", "next-word": "yes", birds: "no" },
      },
    ],
  },
  {
    model: "Claude Haiku 5.5, paid",
    id: "claude-haiku-5-5",
    times: [
      { name: "first time", run: "day06-haiku-1", clear: { route: "yes", "next-word": "yes", birds: "no" } },
      { name: "second time", run: "day06-haiku-2", clear: { route: "yes", "next-word": "yes", birds: "no" } },
    ],
  },
];

/** The rate that PLAN.md uses: $5 is about ₹465. */
const RUPEES = 93;

const here = dirname(fileURLToPath(import.meta.url));
const runOf = (time: Time, concept: string, job: Job) => time.except?.[`${concept}/${job}`] ?? time.except?.[concept] ?? time.run;
const stateOf = (run: string) => JSON.parse(readFileSync(join(here, "runs", run, "state.json"), "utf8")) as State;

function requestsOf(time: Time, concept: string, job: Job): Saved[] {
  const run = runOf(time, concept, job);
  const folder = join(here, "runs", run ?? "", "requests");
  if (!run || !existsSync(folder)) return [];
  return readdirSync(folder)
    .map((file) => JSON.parse(readFileSync(join(folder, file), "utf8")) as Saved)
    .filter(({ id }) => id.startsWith(`${concept}/`) && id.split("/").at(-1)?.startsWith(job));
}

/** How many tries each method needed, or null for one that never got right. */
function triesOf(time: Time, concept: string): (number | null)[] {
  const state = stateOf(runOf(time, concept, "write") ?? "");
  const known = concepts.find((one) => one.id === concept);
  return (known?.approaches ?? []).map(({ id }) => {
    const tries = state.approaches[id]?.tries ?? [];
    const corrected = time.corrected?.[id];
    if (corrected) return corrected;
    return tries.at(-1)?.right ? tries.length : null;
  });
}

const thousands = (value: number) => Math.round(value).toLocaleString("en-US");

function numbers(saved: Saved[]): string[] {
  const sum = (what: (one: Saved) => number) => saved.reduce((all, one) => all + what(one), 0);
  const usd = sum((one) => one.usd);
  return [
    String(sum((one) => one.requests)),
    `${thousands(sum((one) => one.seconds))} s`,
    thousands(sum((one) => one.tokensIn)),
    thousands(sum((one) => one.tokensOut)),
    usd === 0 ? "₹0" : `₹${(usd * RUPEES).toFixed(2)}`,
  ];
}

const table = (head: string[], rows: string[][]) =>
  [head, head.map(() => "---"), ...rows].map((cells) => `| ${cells.join(" | ")} |`).join("\n");

function byConcept(): string {
  const rows = concepts.flatMap(({ id, title }) =>
    COMPARED.flatMap(({ model, times }) =>
      times.map((time) => {
        if (!time.run) return [title, model, time.name, "not run yet", "", "", "", "", "", "", ""];
        const tries = triesOf(time, id);
        const right = tries.every((one) => one !== null) ? "yes" : "no";
        const all = JOBS.flatMap((job) => requestsOf(time, id, job));
        return [title, model, time.name, right, tries.map((one) => one ?? "never").join(" and "), time.clear?.[id] ?? "", ...numbers(all)];
      }),
    ),
  );
  return table(["Concept", "Model", "", "Both methods right?", "Tries", "Drawing clear?", "Requests", "Time", "Tokens in", "Tokens out", "Cost"], rows);
}

function byJob(): string {
  const names = { read: "Reading a paper", write: "Writing a method", draw: "Planning a drawing" };
  const rows = JOBS.flatMap((job) =>
    COMPARED.map(({ model, times }) => {
      const done = times.filter((time) => time.run);
      if (done.length === 0) return [names[job], model, "not run yet", "", "", "", "", ""];
      const all = done.flatMap((time) => concepts.flatMap(({ id }) => requestsOf(time, id, job)));
      return [names[job], model, howGood(job, done)].concat(numbers(all));
    }),
  );
  return table(["Job", "Model", "How good", "Requests", "Time", "Tokens in", "Tokens out", "Cost"], rows);
}

function howGood(job: Job, times: Time[]): string {
  if (job === "draw") {
    const said = times.flatMap((time) => Object.values(time.clear ?? {}));
    return `${said.filter((one) => one === "yes").length} of ${said.length} clear`;
  }
  const tries = times.flatMap((time) => concepts.flatMap(({ id }) => triesOf(time, id)));
  if (job === "write") {
    const first = tries.filter((one) => one === 1).length;
    return `${first} of ${tries.length} right on the first try, ${tries.filter((one) => one !== null).length} within three`;
  }
  const readings = times.flatMap((time) =>
    concepts.flatMap(({ id, approaches }) => approaches.map((approach) => stateOf(runOf(time, id, "read") ?? "").approaches[approach.id])),
  );
  const quotes = readings.reduce((all, one) => all + (one?.reading?.quotes.length ?? 0), 0);
  const real = readings.reduce((all, one) => all + (one?.realQuotes ?? 0), 0);
  return `${real} of ${quotes} quotes are word for word`;
}

export function comparison(): string {
  return `# Free or paid: the comparison

This page is written by \`trial/compare.ts\` from the saved runs. Don't change it by hand. What the runs mean is in \`results.md\`.

**The question:** can a free model get a concept right? The bar is that both methods are right within three tries, for at least two of the three concepts.

**The answer:** yes. Nemotron 3 Ultra passed it twice, with all three concepts, for ₹0. Claude Haiku passed it twice too, with fewer mistakes, for about one rupee a concept. Which one does the work is the owner's choice.

## By concept

${byConcept()}

## By job

A free model may be good at one job and bad at another. Then each job gets the cheapest model that does it well.

${byJob()}

## How to read this

- **Tries** are for the two methods of a concept, in this order: ${concepts.map(({ approaches }) => approaches.map(({ name }) => name).join(" and ")).join("; ")}.
- **Drawing clear?** was judged by eye. Haiku's were judged by the session that built this. Of the free model's, the owner understood the shortest route from the second time. For the other two there's no verdict of the owner's own: next word is noted as clear and the birds as not clear by the session that built this, and the owner didn't object.
- **Birds, first time:** the second try of the three rules is counted as right, by the check that was corrected afterwards. Its third try is still in the numbers. When the birds were asked for again that day, both methods were right on the first try. That isn't counted here, apart from the drawing plan.
- **Birds, second time:** the drawing plan is from the second time of asking. \`results.md\` has both stories.
- **The drawing question was improved** between the first and the second time. Haiku gets the improved one, so compare its drawings with the second time only.
- **Cost** covers only the three jobs that the trial has: reading, coding and drawing, for two methods. The finished app has more jobs. It's in rupees, at ₹${RUPEES} for a dollar, as in \`PLAN.md\`.
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(join(here, "comparison.md"), comparison());
