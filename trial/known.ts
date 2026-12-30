/**
 * Rough sheets of the known concepts, drawn by their hand-written plans:  node trial/known.ts <folder>  and then, in agents/:
 *   uv run python ../trial/png.py <folder>
 * It shows whether the format of Day 7 can say what a picture needs. The real player starts on Day 9.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Checked, fill, readPlan, readRecord } from "../player/formats/check.ts";
import { sheet } from "./sketch.ts";

const known = new URL("../tests/known-concepts/", import.meta.url);
const file = (path: string) => readFileSync(new URL(path, known), "utf8");
const folder = process.argv[2] ?? "";
mkdirSync(folder, { recursive: true });

function good<T>(checked: Checked<T>): T {
  if (!checked.ok) throw new Error(checked.problems.join(" "));
  return checked.value;
}

for (const { name } of readdirSync(known, { withFileTypes: true }).filter((one) => one.isDirectory())) {
  const about: { title: string; approaches: { id: string; name: string }[] } = JSON.parse(file(`${name}/about.json`));
  const plan = good(readPlan(file(`${name}/plan.json`)));
  const records = about.approaches.map(({ id }) => good(readRecord(file(`${name}/${id}.record.json`))));
  const lines = [plan.problem, plan.shapes].map((line) => fill(line, (wanted) => records[0]?.example[wanted]) ?? line);
  writeFileSync(join(folder, `${name}.svg`), sheet(about, plan, records, lines.join("\n")));
}
