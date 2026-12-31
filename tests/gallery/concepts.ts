/// <reference types="vite/client" />
/** The known concepts, as the test pages load them. */
import { type Checked, readPlan, readRecord } from "../../player/formats/check.ts";
import type { Paper } from "../../player/formats/types.ts";
import type { Made } from "../draw/made.ts";

const codes = import.meta.glob<string>("../known-concepts/*/*.js", { query: "?raw", import: "default", eager: true });
const files = import.meta.glob<string>("../known-concepts/*/*.json", { query: "?raw", import: "default", eager: true });

function good<T>(checked: Checked<T>): T {
  if (!checked.ok) throw new Error(checked.problems.join(" "));
  return checked.value;
}

export const KNOWN = ["route", "next-word", "birds"];

/** With the paper and the code of each approach, in the same order. */
export function known(id: string): Made & { papers: Omit<Paper, "id">[]; codes: string[] } {
  const file = (name: string) => files[`../known-concepts/${id}/${name}.json`] ?? "";
  const about: { title: string; approaches: { id: string; name: string; paper: Omit<Paper, "id"> }[] } = JSON.parse(file("about"));
  const shown = about.approaches.map(({ id: approach, name }) => ({ name, record: good(readRecord(file(`${approach}.record`))) }));
  return { title: about.title, plan: good(readPlan(file("plan"))), shown, papers: about.approaches.map(({ paper }) => paper), codes: about.approaches.map(({ id: approach }) => codes[`../known-concepts/${id}/${approach}.js`] ?? "") };
}
