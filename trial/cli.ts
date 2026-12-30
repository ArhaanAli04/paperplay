/**
 * The steps of a trial, one for each job of .github/workflows/trial.yml:
 *   node trial/cli.ts ask     asks the model (needs the key)
 *   node trial/cli.ts test    runs the model's code in the sandbox (never has a key)
 *   node trial/cli.ts draw    asks how to draw it (needs the key)
 * What to do is in .github/ask/trial.json.
 */
import { appendFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { concepts } from "./concepts/index.ts";
import { Model, RunStops } from "./model.ts";
import { type Order, paidSoFar, Run } from "./run.ts";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const order = readOrder(readFileSync(join(root, ".github/ask/trial.json"), "utf8"));
const run = new Run(join(root, "trial/runs", order.run), order);
const command = process.argv[2];
const key = process.env.MODEL_KEY ?? "";

if (command === "test") {
  if (key) throw new Error("this job runs the model's code, so it must not get a key");
  await run.test();
} else if (command === "ask" || command === "draw") {
  const paidBefore = paidSoFar(join(root, "trial/runs"));
  if (order.provider === "anthropic") say(`paid so far, in all runs: $${paidBefore.toFixed(4)} of at most $${order.paidUpToUsd}`);
  const model = new Model(order, {
    key,
    paidBefore,
    fetch,
    save: run.saveRequest,
    now: Date.now,
    wait: (ms) => new Promise((done) => setTimeout(done, ms)),
  });
  if (order.provider === "openrouter") say(`free requests used today before this step: ${await model.today()}`);
  if (command === "draw") await run.draw(model);
  else if (order.mode === "hello") await hello(model);
  else if (order.mode === "trial") {
    await run.ask(model, (id) => ({
      id,
      title: titles()[id] ?? id,
      text: readFileSync(join(root, "papers-text", `${id}.txt`), "utf8"),
    }));
  }
  say(`${model.requests} requests in this step, $${model.usd.toFixed(4)}`);
} else {
  throw new Error("use: node trial/cli.ts ask|test|draw");
}

say(run.state.stopped ? `stopped: ${run.state.stopped}` : `methods still open: ${run.open()}`);
if (process.env.GITHUB_OUTPUT) {
  const more = order.mode === "trial" && !run.state.stopped;
  appendFileSync(process.env.GITHUB_OUTPUT, `more=${more && run.open() > 0 ? "yes" : "no"}\ngo=${more ? "yes" : "no"}\n`);
}

/** One small request, to see that the key works. A busy model isn't a failure of ours, so it only leaves a warning. */
async function hello(model: Model): Promise<void> {
  const question = {
    id: "hello",
    once: true,
    system: "You answer in as few words as possible.",
    prompt: `Which is shorter: a road of 3 km, or two roads of 1 km and 1.5 km together? Answer with one JSON object: { "shorter": "one" } or { "shorter": "two" }.`,
  };
  const answer = await model.ask(question).catch((error: unknown) => {
    if (!(error instanceof RunStops)) throw error;
    say(`::warning::${error.message}`);
    return null;
  });
  if (!answer) return;
  say(`${answer.outcome}: ${answer.text.trim().slice(0, 200)} ${answer.problem ?? ""}`);
  if (answer.outcome !== "ok") process.exitCode = 1;
}

function readOrder(text: string): Order {
  const given = JSON.parse(text) as Partial<Order>;
  const known = concepts.map((concept) => concept.id);
  const full: Order = {
    run: given.run ?? "",
    mode: given.mode ?? "papers",
    provider: given.provider ?? "openrouter",
    model: given.model ?? "",
    concepts: given.concepts ?? known,
    dailyLimit: Math.min(given.dailyLimit ?? 45, 45),
    paidUpToUsd: given.paidUpToUsd ?? 0,
  };
  if (!/^day\d+[a-z]?-[a-z0-9-]+$/.test(full.run)) throw new Error(`the run needs a name such as day04-free-1, not "${full.run}"`);
  if (!full.concepts.every((id) => known.includes(id))) throw new Error(`the concepts are ${known.join(", ")}`);
  return full;
}

function titles(): Record<string, string> {
  const papers = JSON.parse(readFileSync(join(root, "trial/papers.json"), "utf8")) as { id: string; title: string }[];
  return Object.fromEntries(papers.map((paper) => [paper.id, paper.title]));
}

function say(line: string): void {
  process.stdout.write(`${line}\n`);
}
