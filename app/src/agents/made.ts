/** How a run was made: its papers, each version of the code and of the drawing, and what the AI models needed for it. */
import { type Checked, readPlan, readRecord } from "../../../player/formats/check.ts";
import type { DrawingPlan } from "../../../player/formats/types.ts";
import { type Arranged, arrange, type Shown } from "../../../player/layout/arrange.ts";
import { cutOf } from "../../../player/layout/cut.ts";
import { type Agent, call } from "./server.ts";

export interface Paper {
  title: string;
  authors: string[];
  year: number | null;
}

/** What was wrong with a version. */
export interface Fault {
  says: string;
  /** Who sent a drawing back: the Artist's own try, the plain checks, or a model that looked at it. Empty for code. */
  by: "" | "artist" | "checks" | "look";
  expected: string;
  got: string;
  /** Which of its examples went wrong, counted from 0. */
  wrong: number[];
}

/** One version of an approach's code. */
export interface Try {
  slug: string;
  name: string;
  number: number;
  code: string;
  tested: number;
  /** Nothing until the Checker is done with it. */
  passed: boolean | null;
  fault: Fault | null;
}

/** One plan for the drawing, which is the same for every approach. */
export interface Drawing {
  number: number;
  plan: unknown;
  passed: boolean | null;
  fault: Fault | null;
  about: string;
  /** From before "Try the drawing again". */
  old: boolean;
}

/** The AI requests of one agent. Seconds and tokens are what was measured. */
export interface Asked {
  agent: Agent;
  requests: number;
  models: string[];
  tokens: number;
  shortest: number;
  longest: number;
  /** Of the last one. */
  seconds: number;
  wrote: number;
}

export interface Made {
  papers: Paper[];
  tries: Try[];
  drawings: Drawing[];
  asked: Asked[];
}

export const nowDrawn = ({ drawings }: Made): Drawing[] => drawings.filter(({ old }) => !old);
/** The drawings that somebody looked at and sent back. A plan that the Artist itself couldn't draw never got that far. */
export const sentBackNow = (made: Made): Drawing[] => nowDrawn(made).filter(({ passed, fault }) => passed === false && fault?.by !== "artist");

const isMade = (one: unknown): one is Made =>
  typeof one === "object" && one !== null && ["papers", "tries", "drawings", "asked"].every((name) => Array.isArray(Object.entries(one).find(([key]) => key === name)?.[1]));

export const made = (id: string) => call(`/runs/${id}/made`, (said) => (isMade(said) ? said : undefined));

const good = <T>(checked: Checked<T>): T | undefined => (checked.ok ? checked.value : undefined);

/** What the tested code of each approach did. The pictures are drawn from it, here as in a finished visual. */
export const records = (id: string) =>
  call(`/runs/${id}/records`, (said) => {
    if (!Array.isArray(said)) return undefined;
    return said.flatMap((one: unknown): Shown[] => {
      if (typeof one !== "object" || one === null || !("name" in one) || !("record" in one)) return [];
      const record = good(readRecord(JSON.stringify(one.record)));
      return record ? [{ name: String(one.name), record }] : [];
    });
  });

/** A drawing that can be shown, on one of the two sizes. */
export interface Pictures {
  plan: DrawingPlan;
  shown: Shown[];
  steps: number;
  cut: ReturnType<typeof cutOf>;
  at: Extract<Arranged, { ok: true }>["at"];
}

/** Nothing, if the plan can't be drawn. The Artist's own tries may be anything. */
export function picturesOf(plan: unknown, shown: Shown[] | undefined, size: "phone" | "laptop"): Pictures | undefined {
  if (!plan || !shown?.length) return undefined;
  const checked = good(readPlan(JSON.stringify(plan)));
  if (!checked) return undefined;
  const arranged = arrange(checked, shown, size);
  return arranged.ok ? { plan: checked, shown, steps: arranged.steps, cut: cutOf(arranged), at: arranged.at } : undefined;
}
