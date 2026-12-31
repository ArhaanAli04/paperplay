/** Three looks to choose from, on the Design day:  looks.html?look=halves&page=watch&at=5&live=yes. They aren't in the app. */
import "./looks.css";
import * as figures from "./figure.ts";
import * as halves from "./halves.ts";
import * as night from "./night.ts";

const wanted = new URLSearchParams(location.search);
const root = document.getElementById("root");
if (!root) throw new Error("The page has no element with the id root.");
const wide = matchMedia("(min-width: 1000px)").matches;
const dark = matchMedia("(prefers-color-scheme: dark)").matches;
const [moment, live, watches] = [Number(wanted.get("at") ?? 1), wanted.get("live") === "yes", wanted.get("page") === "watch"];
const look = wanted.get("look");
if (look === "night") {
  if (watches) night.watch(root, wide, !dark, moment, live);
  else night.home(root, wide, !dark);
  document.documentElement.classList.toggle("day", !dark);
} else if (look === "halves") {
  if (watches) halves.watch(root, wide, moment, live);
  else halves.home(root, wide);
} else if (watches) figures.watch(root, wide, dark, moment, live);
else figures.home(root, wide, dark);
