/** What the log, the facts and the small line on each screen say. All of it comes from the run, and what it doesn't have is left out. */
import { type Asked, type Drawing, type Fault, type Made, nowDrawn, type Try } from "./made.ts";
import { type Agent, AGENTS, type Run } from "./server.ts";
import { NAMES, rupees } from "./words.ts";

/** "ok" went well, "no" went wrong, and "back" is work that goes back to whoever made it. */
export interface Line {
  who: Agent | "run" | "you";
  what: string;
  end?: string | undefined;
  how?: "ok" | "no" | "back";
}

const count = new Intl.NumberFormat("en");
export const many = (number: number, one: string, more = `${one}s`) => `${count.format(number)} ${number === 1 ? one : more}`;
export const linesOf = (code: string): number => code.trimEnd().split("\n").length;
/** "3 to 5", or only "3" if both are the same. */
const between = (least: number, most: number): string => (least === most ? `${least}` : `${least} to ${most}`);
/** Short times with one digit more. */
export const secondsOf = (seconds: number): string => (seconds < 10 ? String(Math.round(seconds * 10) / 10) : count.format(Math.round(seconds)));
/** How many versions of the code, and how many drawings, somebody gets at most. */
const MOST = 3;
/** So many approaches stand side by side at most. */
const APPROACHES = 4;

/** What somebody is called in short: the last of their names. */
export function paperOf({ authors, year, title }: Made["papers"][number]): string {
  const name = authors[0]?.trim().split(/\s+/).at(-1) ?? title;
  return year === null ? name : `${name}, ${year}`;
}

/** Computers write 149.60000000000002 where people write 149.6. */
const plain = (value: string): string => value.replaceAll(/\d+\.\d{4,}/g, (number) => String(Math.round(Number(number) * 1000) / 1000));
/** "expected 1, got 2". Nothing, if it isn't known or too long for a line. */
export function expectedOf(fault: Fault | null | undefined): string {
  if (!fault?.expected || !fault.got) return "";
  const text = `expected ${plain(fault.expected)}, got ${plain(fault.got)}`;
  return text.length > 44 ? "" : text;
}

/** What the Checker found in a version: "202 of 202", or "93 of 202 wrong". Nothing while it isn't sure. */
export function testedOf({ tested, passed, fault }: Pick<Try, "tested" | "passed" | "fault">): string {
  if (passed === null || tested === 0) return "";
  if (passed) return `${count.format(tested)} of ${count.format(tested)}`;
  return fault?.wrong.length ? `${count.format(fault.wrong.length)} of ${count.format(tested)} wrong` : "";
}

const file = ({ slug, number }: Try) => `${slug}.js${number > 1 ? `, try ${number}` : ""}`;

function built(one: Try): Line[] {
  const wrote: Line = { who: "builders", what: file(one), end: many(linesOf(one.code), "line") };
  // It never ran, so the Checker hasn't seen it
  if (one.passed === false && one.tested === 0) return [wrote, { who: "builders", what: one.fault?.says || "It doesn’t run.", end: "sent back", how: "back" }];
  return [wrote];
}
function checked(one: Try): Line[] {
  if (one.tested === 0) return [];
  if (one.passed === null) return [{ who: "checker", what: file(one), end: `${count.format(one.tested)} so far` }];
  if (one.passed) return [{ who: "checker", what: file(one), end: testedOf(one), how: "ok" }];
  const wrong = one.fault?.wrong.length ?? 0;
  return [
    { who: "checker", what: file(one), end: wrong > 0 ? `${count.format(wrong)} wrong` : "wrong", how: "no" },
    { who: "checker", what: expectedOf(one.fault) || one.fault?.says || "", end: "sent back", how: "back" },
  ];
}
function drawn(one: Drawing, looks: number): Line[] {
  const draws: Line = { who: "artist", what: `drawing ${one.number}` };
  if (one.passed === false && one.fault?.by === "artist") return [draws, { who: "artist", what: one.fault.says, end: "again", how: "back" }];
  // The Artist only hands on what fits both
  draws.end = "fits 2 screens";
  if (one.passed === null) return [draws];
  if (one.passed) return [draws, { who: "reviewer", what: looks > 0 && one.about ? one.about : `drawing ${one.number}`, end: "clear", how: "ok" }];
  return [draws, { who: "reviewer", what: one.fault?.says ?? "", end: "sent back", how: "back" }];
}

export function logOf(run: Run, { papers, tries, drawings, asked }: Made): Line[] {
  const lines: Line[] = papers.map((paper, i) => ({ who: "finder", what: paperOf(paper).replace(", ", "-").toLowerCase(), end: `paper ${i + 1}` }));
  if (run.approaches.length > 0) lines.push({ who: "decider", what: run.approaches.length > 1 ? "compare" : "explain", end: many(run.approaches.length, "approach", "approaches") });
  for (let number = 1; number <= Math.max(0, ...tries.map((one) => one.number)); number++) {
    const round = tries.filter((one) => one.number === number);
    lines.push(...round.flatMap(built), ...round.flatMap(checked));
  }
  for (const { name, dropped } of run.approaches) if (dropped) lines.push({ who: "run", what: name, end: "out", how: "no" });
  const looks = asked.find(({ agent }) => agent === "reviewer")?.requests ?? 0;
  for (const [i, one] of drawings.entries()) {
    if (!one.old && drawings[i - 1]?.old) lines.push({ who: "you", what: "try the drawing again" });
    lines.push(...drawn(one, looks));
  }
  if (run.stage === "ready") lines.push({ who: "run", what: "ready to watch", end: "done", how: "ok" });
  if (run.stage === "stopped") {
    const used = nowDrawn({ papers, tries, drawings, asked }).filter(({ passed }) => passed === false).length;
    lines.push({ who: "run", what: run.redraw && used > 0 ? `${used} of ${MOST} drawings used` : run.reason, end: "stopped", how: "no" });
  }
  return lines;
}

/** Without who makes it, and without the word that it's free. */
export const modelOf = (model: string): string => (model.split("/").at(-1) ?? model).split(":")[0] ?? model;

/** The small line on a screen: exact, and only what was measured or counted. */
export function smallOf(run: Run, made: Made | undefined): string[] {
  if (!made) return [];
  const { requests, paid, rupees: spent } = run.cost;
  const asked = (agent: Agent): Asked | undefined => made.asked.find((one) => one.agent === agent);
  const drawings = nowDrawn(made);
  switch (run.stage) {
    case "finding": {
      const years = [...new Set(made.papers.flatMap(({ year }) => year ?? []))].toSorted((a, b) => a - b);
      if (years.length === 2) return [years.join(" and ")];
      return years.length > 0 ? [between(years[0] ?? 0, years.at(-1) ?? 0)] : [];
    }
    case "deciding":
    case "waiting_for_you":
      return run.approaches.length > 0 ? [`${run.approaches.length} of at most ${APPROACHES}`] : [];
    case "building": {
      const wrote = asked("builders");
      if (!wrote) return [];
      return run.approaches.some(({ attempt }) => attempt > 1) ? [`${secondsOf(wrote.seconds)} s`, many(wrote.wrote, "token")] : [modelOf(wrote.models.at(-1) ?? "")];
    }
    case "checking": {
      const wrong = run.approaches.flatMap(({ name, attempt, state }) => (state === "failed" ? (made.tries.find((one) => one.name === name && one.number === attempt) ?? []) : []));
      return wrong.map(({ fault }) => expectedOf(fault)).filter(Boolean).slice(0, 1);
    }
    case "drawing":
    case "reviewing":
      return drawings.length > 0 ? [`drawing ${drawings.length} of ${MOST}`] : [];
    case "ready":
      return requests > 0 ? [many(requests, "request")] : [];
    default: {
      const cost = paid > 0 ? `${spent > 0 ? rupees(spent) : "less than ₹0.01"} for Haiku` : "₹0";
      return [...(requests > 0 ? [many(requests, "request")] : []), ...(drawings.length > 0 ? [many(drawings.length, "drawing")] : []), ...(requests > 0 ? [cost] : [])];
    }
  }
}

export interface Facts {
  /** Up to three numbers, and what each of them counts. */
  sum: [string, string][];
  models: string[];
  agents: { name: string; did: string; requests: string; took: string }[];
}

export function factsOf(run: Run, { papers, tries, drawings, asked }: Made): Facts {
  const tested = tries.reduce((sum, one) => sum + one.tested, 0);
  const did: Record<Agent, string> = {
    finder: papers.length > 0 ? many(papers.length, "paper") : "",
    decider: run.approaches.length > 0 ? many(run.approaches.length, "approach", "approaches") : "",
    builders: tries.length > 0 ? many(tries.length, "try", "tries") : "",
    checker: tested > 0 ? many(tested, "example") : "",
    artist: drawings.length > 0 ? many(drawings.length, "drawing") : "",
    reviewer: drawings.some((one) => one.passed !== null && one.fault?.by !== "artist") ? many(drawings.filter((one) => one.passed !== null && one.fault?.by !== "artist").length, "drawing") : "",
  };
  const agents = AGENTS.flatMap((agent) => {
    const needed = asked.find((one) => one.agent === agent);
    if (!did[agent] && !needed) return [];
    const [least, most] = [secondsOf(needed?.shortest ?? 0), secondsOf(needed?.longest ?? 0)];
    return [{ name: NAMES[agent], did: did[agent], requests: needed ? many(needed.requests, "request") : "", took: needed ? `${least === most ? least : `${least} to ${most}`} s` : "" }];
  });
  const { requests, rupees: spent } = run.cost;
  const sum: [string, string][] =
    requests > 0
      ? [[count.format(requests), requests === 1 ? "request" : "requests"], [rupees(spent), "cost"], [String(agents.length), agents.length === 1 ? "agent" : "agents"]]
      : [[count.format(tested), tested === 1 ? "example" : "examples"], [String(tries.length), tries.length === 1 ? "try" : "tries"], [String(agents.length), agents.length === 1 ? "agent" : "agents"]];
  return { sum, models: [...new Set(asked.flatMap((one) => one.models))], agents };
}
