/**
 * The three concepts of the trial as finished visuals, for the public test page. The build writes them as files.
 * From Day 30 on, visuals come from the app's own store, and this goes away.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Plugin } from "vite";
import { draw } from "../player/draw/draw.ts";
import { write } from "../player/draw/element.ts";
import type { ThemeName } from "../player/draw/theme.ts";
import { type Checked, readPlan, readRecord, readVisual } from "../player/formats/check.ts";
import type { Paper, Visual } from "../player/formats/types.ts";
import { arrange } from "../player/layout/arrange.ts";
import type { Listed } from "./src/public/saved.ts";

const LINES: Record<string, Record<string, string>> = {
  route: { dijkstra: "Always checks the nearest place next.", "a-star": "Checks places toward the goal first." },
  "next-word": { "top-k": "Keeps a fixed number of the likeliest words.", nucleus: "Keeps the likeliest words until they add up to a target." },
  birds: { reynolds: "Keeps apart, turns the same way, and stays close.", vicsek: "Turns the way its neighbours fly." },
};

const saved = (name: string) => readFileSync(new URL(`../tests/known-concepts/${name}`, import.meta.url), "utf8");

function good<T>(checked: Checked<T>): T {
  if (!checked.ok) throw new Error(checked.problems.join(" "));
  return checked.value;
}

export function firstVisuals(): Visual[] {
  return Object.entries(LINES).map(([id, lines]) => {
    const about: { title: string; approaches: { id: string; name: string; paper: Omit<Paper, "id"> }[] } = JSON.parse(saved(`${id}/about.json`));
    const visual: Visual = {
      version: 1,
      id,
      concept: about.title,
      mode: "compare",
      papers: about.approaches.map(({ id: approach, paper }) => ({ id: approach, ...paper })),
      approaches: about.approaches.map(({ id: approach, name }) => ({
        id: approach,
        name,
        line: lines[approach] ?? "",
        paper: approach,
        code: saved(`${id}/${approach}.js`),
        record: good(readRecord(saved(`${id}/${approach}.record.json`))),
      })),
      plan: good(readPlan(saved(`${id}/plan.json`))),
      limits: [],
      movable: [],
      rivals: [],
      player: "0.2.0",
      public: true,
    };
    return good(readVisual(JSON.stringify(visual)));
  });
}

/** The last step without its words, as a small picture for the list. */
function still({ id, plan, approaches }: Visual, theme: ThemeName): { width: number; height: number; svg: string } {
  const arranged = arrange(plan, approaches, "phone");
  if (!arranged.ok) throw new Error(`${id}: ${arranged.problems.join(" ")}`);
  const picture = arranged.at(arranged.steps);
  const top = Math.min(...picture.panels.map(({ y }) => y));
  const left = Math.min(...picture.panels.map(({ x }) => x));
  const height = Math.max(...picture.panels.map((panel) => panel.y + panel.height)) - top;
  const width = Math.max(...picture.panels.map((panel) => panel.x + panel.width)) - left;
  const drawn = draw({ ...picture, lines: [], names: [], numbers: [], sentences: [] }, theme);
  return { width, height, svg: write({ ...drawn, attrs: { ...drawn.attrs, width, height, viewBox: `${left} ${top} ${width} ${height}` } }) };
}

/** Every file of the public page, by its address. */
export function files(): Map<string, string> {
  const made = new Map<string, string>();
  const list: Listed[] = [];
  for (const visual of firstVisuals()) {
    const { id, concept, approaches } = visual;
    const { width, height, svg } = still(visual, "light");
    made.set(`public/visuals/${id}.json`, JSON.stringify(visual));
    made.set(`public/visuals/${id}-light.svg`, svg);
    made.set(`public/visuals/${id}-dark.svg`, still(visual, "dark").svg);
    list.push({ id, concept, approaches: approaches.map(({ name }) => name), width, height });
  }
  made.set("public/visuals.json", JSON.stringify(list));
  return made;
}

const TYPES: Record<string, string> = { json: "application/json", svg: "image/svg+xml" };

export function firstVisualFiles(): Plugin {
  return {
    name: "first-visuals",
    generateBundle() {
      for (const [fileName, source] of files()) this.emitFile({ type: "asset", fileName, source });
    },
    configureServer({ middlewares }) {
      middlewares.use((request, response, next) => {
        const name = request.url?.slice(1) ?? "";
        const text = files().get(name);
        if (text === undefined) {
          next();
          return;
        }
        response.setHeader("Content-Type", TYPES[name.split(".").at(-1) ?? ""] ?? "text/plain");
        response.end(text);
      });
    },
  };
}

/** Tells the service worker which files belong to this build, and gives the build a name of its own. */
export function offlineFiles(): Plugin {
  return {
    name: "offline-files",
    enforce: "post",
    generateBundle(_, bundle) {
      const worker = bundle["sw.js"];
      if (worker?.type !== "chunk") throw new Error("The build has no sw.js.");
      const parts = Object.values(bundle).filter(({ fileName }) => fileName !== "sw.js" && !fileName.endsWith(".json")).toSorted((a, b) => (a.fileName < b.fileName ? -1 : 1));
      const hash = createHash("sha256");
      for (const part of parts) hash.update(part.fileName).update(part.type === "chunk" ? part.code : part.source);
      const addresses = parts.map(({ fileName }) => (fileName === "index.html" ? "/" : `/${fileName}`));
      worker.code = worker.code.replace("FILES_OF_BUILD", () => JSON.stringify(addresses)).replace("NAME_OF_BUILD", () => JSON.stringify(hash.digest("hex").slice(0, 12)));
    },
  };
}
