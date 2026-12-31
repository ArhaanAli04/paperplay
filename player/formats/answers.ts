/** What the checker says about many files at once. scripts/compare_checkers.py sends them and compares with Python. */
import { readFileSync } from "node:fs";
import { readPlan, readRecord, readSheet, readVisual } from "./check.ts";

const readers = { record: readRecord, plan: readPlan, visual: readVisual, sheet: readSheet };
const files: { kind: keyof typeof readers; text: string }[] = JSON.parse(readFileSync(0, "utf8"));
const answers = files.map(({ kind, text }) => {
  const checked = readers[kind](text);
  return checked.ok ? [] : checked.problems;
});
process.stdout.write(JSON.stringify(answers));
