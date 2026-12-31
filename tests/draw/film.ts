/**
 * Writes the pictures of a film, 30 for every second, to turn them into a video:
 *   node tests/draw/film.ts <concept> <folder> [light or dark]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { draw, file } from "../../player/draw/draw.ts";
import { el } from "../../player/draw/element.ts";
import { words } from "../../player/draw/parts.ts";
import { THEMES } from "../../player/draw/theme.ts";
import { arrange } from "../../player/layout/arrange.ts";
import { Clock } from "../../player/play/clock.ts";
import { filmOf } from "../../player/play/film.ts";
import { knownConcept } from "../layouts/examples.ts";
import { MADE } from "./made.ts";

const [, , id = "", folder = "", theme = "light"] = process.argv;
if (theme !== "light" && theme !== "dark") throw new Error("The last word is light or dark.");
const look = theme;
const { title, plan, shown } = (Object.entries(MADE).find(([name]) => name === id)?.[1] ?? (() => knownConcept(id)))();
const arranged = arrange(plan, shown, "phone");
if (!arranged.ok) throw new Error(arranged.problems.join(" "));
const film = filmOf(arranged);
const clock = new Clock(film);
mkdirSync(folder, { recursive: true });

let count = 0;
/** The first and the last picture stay for a while. */
function save(times = 1): void {
  const picture = draw(film.at(clock.moment), look);
  const height = 2 * Math.ceil((Number(picture.attrs.height) + 84) / 2);
  const page = el(
    "svg",
    { xmlns: "http://www.w3.org/2000/svg", viewBox: `0 0 390 ${height}`, width: 390, height },
    words({ text: title, x: 16, y: 42, size: 22, weight: 600, width: 0 }, THEMES[look].ink),
    el("g", { transform: "translate(16 62)" }, picture),
  );
  const text = file(page, look, 720 / 390);
  for (let i = 0; i < times; i++) writeFileSync(join(folder, `${String(count++).padStart(5, "0")}.svg`), text);
}

save(30);
clock.play();
while (clock.playing) {
  clock.tick(1000 / 30);
  save();
}
save(60);
