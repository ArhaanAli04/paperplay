/** Home as it is once the owner has made some visuals. They're real ones, with names as the agent server gives them. */
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import type { Listed } from "../../app/src/mine/saved.ts";
import { readVisual } from "../../player/formats/check.ts";
import type { Visual } from "../../player/formats/types.ts";
import { MADE } from "../draw/made.ts";

const PAPER = { title: "A paper of the tests", authors: "Nobody", year: 2026, link: "https://example.com/paper" };
const read = (name: string) => JSON.parse(readFileSync(new URL(`../known-concepts/cache/${name}.json`, import.meta.url), "utf8"));

function saved(id: string, concept: string, plan: unknown, shown: { name: string; record: { approach: string } }[]): Visual {
  const visual = {
    version: 1,
    id,
    concept,
    mode: shown.length > 1 ? "compare" : "explain",
    papers: [{ id: "paper-1", ...PAPER }],
    approaches: shown.map(({ name, record }) => ({ id: record.approach, name, line: "In one plain line.", paper: "paper-1", code: "function run() {}", record })),
    plan,
    limits: [],
    movable: [],
    rivals: [],
    player: "0.2.0",
    public: false,
  };
  const checked = readVisual(JSON.stringify(visual));
  if (!checked.ok) throw new Error(checked.problems.join(" "));
  return checked.value;
}

/** The newest first. */
export const MINE: Visual[] = [
  (() => {
    const about: { title: string; approaches: { id: string; name: string }[] } = read("about");
    return saved("what-a-small-memory-keeps-0c5b6f0e", about.title, read("plan"), about.approaches.map(({ id, name }) => ({ name, record: read(`${id}.record`) })));
  })(),
  ...Object.entries(MADE).map(([id, make], i) => {
    const { title, plan, shown } = make();
    return saved(`${id}-1a2b3c4${i}`, title, plan, shown.slice(0, 4));
  }),
];
export const listed = ({ id, concept, approaches }: Visual): Listed => ({ id, concept, approaches: approaches.map(({ name }) => name) });

/** From now on, the app's store has these visuals before the first three. What is deleted there is gone. Use it without the service worker. */
export async function has(page: Page, visuals: Visual[], first = true): Promise<string[]> {
  const gone: string[] = [];
  await page.route("**/api/visuals", async (route) => {
    const three: Listed[] = first ? await (await route.fetch()).json() : [];
    await route.fulfill({ json: [...visuals.map(listed), ...three].filter(({ id }) => !gone.includes(id)) });
  });
  await page.route("**/api/visuals/*", async (route) => {
    const id = new URL(route.request().url()).pathname.split("/").at(-1) ?? "";
    if (route.request().method() === "DELETE") {
      gone.push(id);
      return route.fulfill({ json: { status: "ok" } });
    }
    const mine = visuals.find((one) => one.id === id);
    if (gone.includes(id)) return route.fulfill({ status: 404, json: { problem: "There's no such visual." } });
    return mine ? route.fulfill({ json: mine }) : route.fallback();
  });
  return gone;
}
