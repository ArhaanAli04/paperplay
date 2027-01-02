/** What the demo shows. Codes, tests, complaints and the Builders' times come from saved runs with a real AI model. */
import aStar from "../../../tests/saved-answers/runs/day25-free-1/route-a-star-1.json";
import dijkstra from "../../../tests/saved-answers/runs/day25-free-1/route-dijkstra-1.json";
import oldest from "../../../tests/saved-answers/runs/day25-free-1/cache-first-in-1.json";
import unused1 from "../../../tests/saved-answers/runs/day25-free-1/cache-least-used-1.json";
import unused2 from "../../../tests/saved-answers/runs/day25-free-1/cache-least-used-4.json";
import routePlan from "../../../tests/saved-answers/artist/route-1.json";
import cachePlan from "../../../tests/known-concepts/cache/plan.json";
import aStarSteps from "../../../tests/known-concepts/route/a-star.record.json";
import oldestSteps from "../../../tests/known-concepts/cache/first-in.record.json";
import unusedSteps from "../../../tests/known-concepts/cache/least-used.record.json";

const js = ({ text }: { text: string }) => (/```js\n([\s\S]*?)```/.exec(text)?.[1] ?? "").trimEnd();
export const CODE = { aStar: js(aStar), dijkstra: js(dijkstra), oldest: js(oldest), unused1: js(unused1), unused2: js(unused2) };
export const lines = (code: string) => code.split("\n").length;

const plan = JSON.parse(routePlan.plan);
const without = ({ label: _, ...part }: { label?: string }) => part;
const A = [{ name: "A*", record: aStarSteps }];
/** Three drawings that the plain checks let through, drawn by the app's own player. What is said about them is made up. */
export const TRIES = [
  { plan: { ...plan, problem: "Find the shortest route.", parts: plan.parts.map(without) }, shown: A, at: 1, says: "I can’t tell where it starts, or where it wants to go." },
  { plan: { ...plan, looks: { ...plan.looks, finish: [{ part: "place-*", colour: "rejected" }] } }, shown: A, at: 1, says: "I see it look at places. I never see a route." },
  { plan: { ...plan, number: { from: "count", one: "place left", many: "places left" } }, shown: A, at: 0.72, says: "It counts “places left”, but the number goes up." },
] as const;
export const CACHE = { plan: cachePlan, shown: [{ name: "Oldest goes", record: oldestSteps }, { name: "Longest unused goes", record: unusedSteps }] };

export const AGENTS = ["Finder", "Decider", "Builders", "Checker", "Artist", "Reviewer"] as const;
/** Drawn for the demo, in the way of the app's own signs. */
export const SIGNS = [
  "M10.6 4.6a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM15 15l4.6 4.6",
  "M12 20v-6.4M12 13.6 6 8M12 13.6 18 8M6 12.4V8h4.4M18 12.4V8h-4.4",
  "m8.4 7.4-4.6 4.6 4.6 4.6M15.6 7.4l4.6 4.6-4.6 4.6",
  "m5.6 12.6 4.3 4.3 8.5-9.3",
  "M4.6 19.4l1-4.2L15.9 4.9a1.9 1.9 0 0 1 2.7 0l.5.5a1.9 1.9 0 0 1 0 2.7L8.8 18.4z",
  "M2.8 12S6.2 6 12 6s9.2 6 9.2 6-3.4 6-9.2 6-9.2-6-9.2-6zM12 9.6a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8z",
];

/** who, what, how it went: a line of the log. "back" is a handoff that goes back. */
export type Line = { who: string; what: string; end?: string; how?: "ok" | "no" | "back" };
export const STOPPED_LOG: Line[] = [
  { who: "finder", what: "hart-1968, dijkstra-1959", end: "2 papers" },
  { who: "decider", what: "compare on one map", end: "2 of 2" },
  { who: "builders", what: "a-star.js", end: `${lines(CODE.aStar)} lines` },
  { who: "builders", what: "dijkstra.js", end: `${lines(CODE.dijkstra)} lines` },
  { who: "checker", what: "a-star.js", end: "202 of 202", how: "ok" },
  { who: "checker", what: "dijkstra.js", end: "201 of 201", how: "ok" },
  { who: "artist", what: "drawing 1", end: "fits 2 screens" },
  { who: "reviewer", what: "no start, no goal", end: "sent back", how: "back" },
  { who: "artist", what: "drawing 2", end: "fits 2 screens" },
  { who: "reviewer", what: "no route at the end", end: "sent back", how: "back" },
  { who: "artist", what: "drawing 3", end: "fits 2 screens" },
  { who: "reviewer", what: "“left” goes up", end: "sent back", how: "back" },
  { who: "run", what: "3 of 3 drawings used", end: "stopped", how: "no" },
];
/** Of the agents that a real model has played already, in the saved runs. The others have made-up numbers, with a mark. */
export type Fact = { agent: string; tries: string; asked: number; took: string; made?: true };
export const STOPPED_FACTS: Fact[] = [
  { agent: "Finder", tries: "1 try", asked: 1, took: "4 s", made: true },
  { agent: "Decider", tries: "1 try", asked: 1, took: "6 s", made: true },
  { agent: "Builders", tries: "1 try each", asked: 2, took: "10 to 130 s" },
  { agent: "Checker", tries: "403 examples", asked: 5, took: "40 to 170 s" },
  { agent: "Artist", tries: "3 tries", asked: 3, took: "70 s", made: true },
  { agent: "Reviewer", tries: "18 pictures", asked: 6, took: "55 s", made: true },
];
export const WORK_FACTS: Fact[] = [
  { agent: "Finder", tries: "1 try", asked: 1, took: "4 s", made: true },
  { agent: "Decider", tries: "1 try", asked: 1, took: "6 s", made: true },
  { agent: "Builders", tries: "2 tries", asked: 3, took: "10 to 130 s" },
  { agent: "Checker", tries: "606 examples", asked: 6, took: "40 to 170 s" },
  { agent: "Artist", tries: "1 try", asked: 1, took: "24 s", made: true },
  { agent: "Reviewer", tries: "6 pictures", asked: 2, took: "18 s", made: true },
];
export const MODEL = "nvidia/nemotron-3-ultra-550b-a55b:free";
