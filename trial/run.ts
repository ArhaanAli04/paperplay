import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { findCode, type Plan, planFrom, readingFrom, realQuotes } from "./answers.ts";
import { conceptBy } from "./concepts/index.ts";
import { judge } from "./judge.ts";
import { type Answer, RunStops, type Question, type Saved } from "./model.ts";
import { drawRequest, type Earlier, type Reading, readRequest, writeRequest } from "./requests.ts";
import type { StepRecord } from "./types.ts";

export const MOST_TRIES = 3;

export interface Try {
  file: string;
  /** Missing until the sandbox job has tested it. */
  right?: boolean;
  problems?: string[];
}

export interface ApproachState {
  reading?: Reading;
  realQuotes?: number;
  tries: Try[];
  gaveUp?: string;
}

/** Everything that a run has done so far. It's saved after each step, so that a run can stop and carry on later. */
export interface State {
  run: string;
  provider: string;
  model: string;
  approaches: Record<string, ApproachState>;
  plans: Record<string, { plan?: Plan; gaveUp?: string }>;
  stopped?: string;
}

/** What this run is. A session writes it to .github/ask/trial.json. */
export interface Order {
  run: string;
  mode: "papers" | "hello" | "trial";
  provider: "openrouter" | "anthropic";
  model: string;
  concepts: string[];
  dailyLimit: number;
  paidUpToUsd: number;
}

export type Asker = { ask: (question: Question) => Promise<Answer> };
export type Papers = (id: string) => { id: string; title: string; text: string };

export class Run {
  readonly folder: string;
  readonly order: Order;
  readonly state: State;

  constructor(folder: string, order: Order) {
    this.folder = folder;
    this.order = order;
    const file = join(folder, "state.json");
    this.state = existsSync(file)
      ? (JSON.parse(readFileSync(file, "utf8")) as State)
      : { run: order.run, provider: order.provider, model: order.model, approaches: {}, plans: {} };
    if (this.state.model !== order.model) throw new Error(`the run ${order.run} was started with ${this.state.model}, so it needs a new name`);
  }

  write(name: string, content: unknown): void {
    const file = join(this.folder, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, typeof content === "string" ? content : `${JSON.stringify(content, null, 2)}\n`);
  }

  save(): void {
    this.write("state.json", this.state);
    this.write("summary.md", this.summary());
  }

  saveRequest = (entry: Saved): void => {
    const name = entry.id.replaceAll("/", "-");
    let file = `requests/${name}.json`;
    for (let i = 2; existsSync(join(this.folder, file)); i++) file = `requests/${name}-again-${i}.json`;
    this.write(file, entry);
  };

  private *each() {
    for (const id of this.order.concepts) {
      const concept = conceptBy(id);
      for (const approach of concept.approaches) {
        const state = (this.state.approaches[approach.id] ??= { tries: [] });
        yield { concept, approach, state };
      }
    }
  }

  /** Is there anything left that the model has to write, or the sandbox has to test? */
  open(): number {
    return [...this.each()].filter(({ state }) => !state.gaveUp && !state.tries.at(-1)?.right && state.tries.length < MOST_TRIES).length;
  }

  /** The job with the key: reads what isn't read yet, and writes the next version of what isn't right yet. */
  async ask(model: Asker, papers: Papers): Promise<void> {
    await this.untilTheLimit(async () => {
      for (const { concept, approach, state } of this.each()) {
        if (state.gaveUp) continue;
        if (!state.reading) {
          const paper = papers(approach.paper);
          const reading = await twice(model, readRequest(concept, approach, paper), readingFrom);
          if (!reading.ok) {
            state.gaveUp = `The paper's method couldn't be read: ${reading.problem}`;
            this.save();
            continue;
          }
          state.reading = reading.value;
          state.realQuotes = realQuotes(reading.value.quotes, paper.text);
          this.save();
        }
        const last = state.tries.at(-1);
        if ((last && last.right !== false) || state.tries.length >= MOST_TRIES) continue;
        const earlier = state.tries.map((one): Earlier => ({
          code: readFileSync(join(this.folder, one.file), "utf8"),
          problems: one.problems ?? [],
        }));
        const answer = await model.ask(writeRequest(concept, approach, state.reading, earlier));
        const code = answer.outcome === "ok" ? findCode(answer.text) : { ok: false as const, problem: trouble(answer) };
        const file = `${concept.id}/${approach.id}-${state.tries.length + 1}.js`;
        this.write(file, code.ok ? `${code.value}\n` : `// ${code.problem}\n`);
        state.tries.push(code.ok ? { file } : { file, right: false, problems: [code.problem] });
        this.save();
      }
    });
  }

  /** The job without a key: runs the newest version of each method in the sandbox, against the known answers. */
  async test(): Promise<void> {
    for (const { concept, approach, state } of this.each()) {
      const last = state.tries.at(-1);
      if (!last || last.right !== undefined) continue;
      const verdict = await judge(concept, approach.id, readFileSync(join(this.folder, last.file), "utf8"));
      last.right = verdict.right;
      const { right, failed, tried, problems } = verdict;
      this.write(`${last.file.slice(0, -3)}.test.json`, { right, failed, tried, problems });
      if (verdict.right) this.write(`${concept.id}/${approach.id}.record.json`, `${JSON.stringify(verdict.record)}\n`);
      else last.problems = verdict.problems;
      this.save();
    }
    this.save();
  }

  /** The job with the key, once more: how should it be drawn? Only for concepts where both methods are right. */
  async draw(model: Asker): Promise<void> {
    await this.untilTheLimit(async () => {
      for (const id of this.order.concepts) {
        const concept = conceptBy(id);
        const files = concept.approaches.map((approach) => join(this.folder, `${id}/${approach.id}.record.json`));
        if (this.state.plans[id] || !files.every((file) => existsSync(file))) continue;
        const records = files.map((file) => JSON.parse(readFileSync(file, "utf8")) as StepRecord);
        const plan = await twice(model, drawRequest(concept, records), (text) => planFrom(text, concept.kinds, records));
        this.state.plans[id] = plan.ok ? { plan: plan.value } : { gaveUp: plan.problem };
        this.save();
      }
    });
  }

  private async untilTheLimit(work: () => Promise<void>): Promise<void> {
    delete this.state.stopped;
    try {
      await work();
    } catch (error) {
      if (!(error instanceof RunStops)) throw error;
      this.state.stopped = error.message;
    } finally {
      this.save();
    }
  }

  /** What each concept needed, split by job, because a model may be good at one and bad at another. */
  private numbers(): string[] {
    const folder = join(this.folder, "requests");
    if (!existsSync(folder)) return [];
    const saved = readdirSync(folder).map((file) => JSON.parse(readFileSync(join(folder, file), "utf8")) as Saved);
    const lines = ["", "| Concept | Job | Requests | Tokens in | Tokens out | Seconds | Cost |", "| --- | --- | --- | --- | --- | --- | --- |"];
    for (const id of this.order.concepts) {
      for (const job of ["read", "write", "draw"]) {
        const of = saved.filter((one) => one.id.startsWith(`${id}/`) && one.id.split("/").at(-1)?.startsWith(job));
        if (of.length === 0) continue;
        const numbers = [sum(of, "requests"), sum(of, "tokensIn"), sum(of, "tokensOut"), Math.round(sum(of, "seconds"))];
        lines.push(`| ${conceptBy(id).title} | ${job} | ${numbers.join(" | ")} | $${sum(of, "usd").toFixed(4)} |`);
      }
    }
    return lines;
  }

  /** What each concept needed, split by job, because a model may be good at one and bad at another. */
  private numbers(): string[] {
    const folder = join(this.folder, "requests");
    if (!existsSync(folder)) return [];
    const saved = readdirSync(folder).map((file) => JSON.parse(readFileSync(join(folder, file), "utf8")) as Saved);
    const sum = (of: Saved[], what: "requests" | "tokensIn" | "tokensOut" | "seconds" | "usd") => of.reduce((all, one) => all + one[what], 0);
    const lines = ["", "| Concept | Job | Requests | Tokens in | Tokens out | Seconds | Cost |", "| --- | --- | --- | --- | --- | --- | --- |"];
    for (const id of this.order.concepts) {
      for (const job of ["read", "write", "draw"]) {
        const of = saved.filter((one) => one.id.startsWith(`${id}/`) && one.id.split("/").at(-1)?.startsWith(job));
        if (of.length === 0) continue;
        const numbers = [sum(of, "requests"), sum(of, "tokensIn"), sum(of, "tokensOut"), Math.round(sum(of, "seconds"))];
        lines.push(`| ${conceptBy(id).title} | ${job} | ${numbers.join(" | ")} | $${sum(of, "usd").toFixed(4)} |`);
      }
    }
    return lines;
  }

  summary(): string {
    const lines = [
      `# ${this.state.run}`,
      "",
      `Model: \`${this.state.model}\`. Three tries at most for each method.`,
      "",
      "| Concept | Method | Quotes found in the paper | Right? | Tries | What was wrong |",
      "| --- | --- | --- | --- | --- | --- |",
    ];
    for (const { concept, approach, state } of this.each()) {
      const right = state.tries.at(-1)?.right;
      const wrong = [state.gaveUp, ...state.tries.map((one, i) => (one.problems ? `${i + 1}. ${one.problems[0]?.split(" It happened with")[0]}` : ""))];
      const found = state.reading ? `${state.realQuotes ?? 0} of ${state.reading.quotes.length}` : "";
      const cell = wrong.filter(Boolean).join("<br>").replaceAll("|", "\\|").slice(0, 900);
      lines.push(`| ${concept.title} | ${approach.name} | ${found} | ${right === undefined ? "not tested" : right ? "yes" : "no"} | ${state.tries.length} | ${cell} |`);
    }
    lines.push(...this.numbers());
    lines.push(...this.numbers());
    for (const [id, { gaveUp }] of Object.entries(this.state.plans)) {
      lines.push("", `Drawing plan for ${conceptBy(id).title}: ${gaveUp ? `not usable. ${gaveUp}` : "usable"}`);
    }
    if (this.state.stopped) lines.push("", `**Stopped before the end:** ${this.state.stopped} Start the same run again to carry on.`);
    return `${lines.join("\n")}\n`;
  }
}

/** What all paid requests in all saved runs have cost, in dollars. */
export function paidSoFar(runs: string): number {
  if (!existsSync(runs)) return 0;
  const folders = readdirSync(runs).map((run) => join(runs, run, "requests"));
  const saved = folders.flatMap((folder) =>
    existsSync(folder) ? readdirSync(folder).map((file) => JSON.parse(readFileSync(join(folder, file), "utf8")) as Saved) : [],
  );
  return sum(saved, "usd");
}

/** An answer in the wrong shape is asked for once more, with the exact complaint. */
async function twice<T>(
  model: Asker,
  question: Question,
  check: (text: string) => { ok: true; value: T } | { ok: false; problem: string },
): Promise<{ ok: true; value: T } | { ok: false; problem: string }> {
  let result = await once(question);
  if (!result.ok) {
    result = await once({
      ...question,
      id: `${question.id}-repair`,
      prompt: `${question.prompt}\n\nYour last answer couldn't be used: ${result.problem} Answer again, with the whole JSON object.`,
    });
  }
  return result;

  async function once(asked: Question) {
    const answer = await model.ask(asked);
    return answer.outcome === "ok" ? check(answer.text) : { ok: false as const, problem: trouble(answer) };
  }
}

function trouble(answer: Answer): string {
  const says = { ok: "", empty: "The answer was empty.", cut: "The answer broke off.", refused: "The model refused to answer.", error: "The request failed." };
  return `${says[answer.outcome]}${answer.problem ? ` ${answer.problem}` : ""}`;
}

function sum(of: Saved[], what: "requests" | "tokensIn" | "tokensOut" | "seconds" | "usd"): number {
  return of.reduce((all, one) => all + one[what], 0);
}
