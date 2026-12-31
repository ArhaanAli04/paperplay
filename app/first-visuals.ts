/**
 * The three concepts of the trial as finished visuals, for the public test page. The build writes them as files.
 * From Day 30 on, visuals come from the app's own store, and this goes away.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Plugin } from "vite";
import { drawPanel } from "../player/draw/draw.ts";
import { write } from "../player/draw/element.ts";
import { type Checked, readPlan, readRecord, readVisual } from "../player/formats/check.ts";
import type { Paper, Visual } from "../player/formats/types.ts";
import { arrange } from "../player/layout/arrange.ts";
import { cutOf } from "../player/layout/cut.ts";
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

/** The last step of the last approach, for the start page when a visual can't be loaded. */
function still({ id, plan, approaches }: Visual): string {
  const arranged = arrange(plan, approaches.slice(-1), "phone");
  if (!arranged.ok) throw new Error(`${id}: ${arranged.problems.join(" ")}`);
  const drawn = drawPanel(arranged.at(arranged.steps), 0, cutOf(arranged), "dark");
  return write({ ...drawn, attrs: { xmlns: "http://www.w3.org/2000/svg", ...drawn.attrs } });
}

/** Every file of the public page, by its address. */
export function files(): Map<string, string> {
  const made = new Map<string, string>();
  const list: Listed[] = [];
  for (const visual of firstVisuals()) {
    const { id, concept, approaches } = visual;
    made.set(`public/visuals/${id}.json`, JSON.stringify(visual));
    made.set(`public/visuals/${id}.svg`, still(visual));
    list.push({ id, concept, approaches: approaches.map(({ name }) => name) });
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

/** The sandbox with its engine. It's larger than the app itself, and most visits don't need it. */
const ENGINE = /^assets\/(sandbox|emscripten-module)-/;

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
      const addresses = (wanted: boolean) => JSON.stringify(parts.filter(({ fileName }) => ENGINE.test(fileName) === wanted).map(({ fileName }) => (fileName === "index.html" ? "/" : `/${fileName}`)));
      worker.code = worker.code
        .replace("FILES_OF_BUILD", () => addresses(false))
        .replace("ENGINE_OF_BUILD", () => addresses(true))
        .replace("NAME_OF_BUILD", () => JSON.stringify(hash.digest("hex").slice(0, 12)));
    },
  };
}
