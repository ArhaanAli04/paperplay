/**
 * Draws the rough sheets of one run:  node trial/pictures.ts <run>  and then, in agents/:
 *   uv run python ../trial/png.py ../trial/runs/<run>/pictures
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { concepts } from "./concepts/index.ts";
import type { State } from "./run.ts";
import { type DrawingPlan, sheet, show } from "./sketch.ts";
import type { Facts, StepRecord } from "./types.ts";

/** What the picture is about, in our own words. The plan doesn't say it. */
const CAPTIONS: Record<string, (example: Facts) => string> = {
  route: ({ from, to }) => `The same map twice. Find the way from ${show(from)} to ${show(to)}.`,
  "next-word": () => "The same words twice. Which ones stay in the draw?",
  birds: () => "The same birds twice. Each one follows its own rule.",
};

const folder = join(dirname(fileURLToPath(import.meta.url)), "runs", process.argv[2] ?? "");
const { plans } = JSON.parse(readFileSync(join(folder, "state.json"), "utf8")) as State;
for (const concept of concepts) {
  const plan = plans[concept.id]?.plan as unknown as DrawingPlan | undefined;
  const files = concept.approaches.map((approach) => join(folder, concept.id, `${approach.id}.record.json`));
  if (!plan || !files.every((file) => existsSync(file))) continue;
  const records = files.map((file) => JSON.parse(readFileSync(file, "utf8")) as StepRecord);
  mkdirSync(join(folder, "pictures"), { recursive: true });
  const caption = CAPTIONS[concept.id]?.(records[0]?.example as Facts) ?? "";
  writeFileSync(join(folder, "pictures", `${concept.id}.svg`), sheet(concept, plan, records, caption));
}
