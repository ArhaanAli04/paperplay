/**
 * The app's own visual screen, with any concept and any number of pictures:  visual.html?concept=sorting&count=4
 * It isn't part of the app.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../../app/src/look/look.css";
import { Icon } from "../../app/src/look/Icon.tsx";
import { Lights } from "../../app/src/look/Lights.tsx";
import { type Shows, VisualScreen } from "../../app/src/visual/VisualScreen.tsx";
import type { Paper } from "../../player/formats/types.ts";
import { flock } from "../draw/flock.ts";
import { MADE, type Made } from "../draw/made.ts";
import { KNOWN, known } from "./concepts.ts";

const PAPER: Omit<Paper, "id"> = { title: "A paper that doesn’t exist", authors: "Nobody", year: 2026, link: "https://example.com/paper" };

function concept(id: string): Made & { papers?: Omit<Paper, "id">[]; codes?: string[] } {
  if (KNOWN.includes(id)) return known(id);
  if (id === "flock") return flock(known("birds").plan, 150);
  const make = Object.entries(MADE).find(([name]) => name === id)?.[1];
  if (!make) throw new Error(`There is no concept "${id}".`);
  return make();
}

const wanted = new URLSearchParams(location.search);
const { title, plan, shown, papers = [], codes = [] } = concept(wanted.get("concept") ?? "route");
/** More pictures than there are approaches: the same ones again, under another name. */
const all = Array.from({ length: Number(wanted.get("count") ?? shown.length) }, (_, i) => {
  const [one, paper, again] = [shown[i % shown.length], papers[i % shown.length] ?? PAPER, i >= shown.length];
  if (!one) throw new Error("This concept has no approach.");
  const id = `${one.record.approach}${again ? "-again" : ""}`;
  return { id, name: `${one.name}${again ? " again" : ""}`, line: "How it goes about it, in one plain line.", paper: { ...paper, id }, record: { ...one.record, approach: id }, code: codes[i % shown.length] };
});
const visual: Shows = { concept: title, plan, papers: all.map(({ paper }) => paper), approaches: all.map(({ id, name, line, record, code = "" }) => ({ id, name, line, record, paper: id, code })) };

const root = document.getElementById("root");
if (!root) throw new Error("The page has no element with the id root.");
createRoot(root).render(
  <StrictMode>
    <Lights />
    <VisualScreen
      visual={visual}
      back={
        <a href="/" className="sign glass" aria-label="All visuals">
          <Icon of="back" />
        </a>
      }
    />
  </StrictMode>,
);
