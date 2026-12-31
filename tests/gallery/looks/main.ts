/**
 * Three looks to choose from, on the Design day. They aren't in the app.
 * looks.html lets you go through them, and looks.html?look=halves&page=watch&at=5 stands still for a picture.
 */
import "./looks.css";
import * as figures from "./figure.ts";
import * as halves from "./halves.ts";
import * as night from "./night.ts";
import { html } from "./scene.ts";

const LOOKS = { figure: "Figure", night: "Night", halves: "Two sides" } as const;
type Look = keyof typeof LOOKS;

const wanted = new URLSearchParams(location.search);
const top = document.documentElement;
const isLook = (name: string | null | undefined): name is Look => name === "figure" || name === "night" || name === "halves";
const asked = wanted.get("look");
const isDark = () => (top.dataset["theme"] ? top.dataset["theme"] === "dark" : matchMedia("(prefers-color-scheme: dark)").matches);

/** Night with the letters of one of the other two looks:  &letters=wide or &letters=book */
const letters = wanted.get("letters");
if (letters === "wide" || letters === "book") top.classList.add(letters);

let stop: (() => void) | undefined;

function show(root: HTMLElement, look: Look, watches: boolean, moment: number, live: boolean): void {
  stop?.();
  stop = undefined;
  root.replaceChildren();
  const [wide, dark] = [matchMedia("(min-width: 1000px)").matches, isDark()];
  top.classList.toggle("day", look === "night" && !dark);
  if (look === "night") stop = watches ? night.watch(root, !dark, moment, live) : night.home(root, !dark);
  else if (look === "halves") stop = watches ? halves.watch(root, moment, live) : halves.home(root, wide);
  else stop = watches ? figures.watch(root, wide, dark, moment, live) : figures.home(root, dark);
}

const root = document.getElementById("root");
if (!root) throw new Error("The page has no element with the id root.");
if (isLook(asked)) show(root, asked, wanted.get("page") === "watch", Number(wanted.get("at") ?? 1), wanted.get("live") === "yes");
else {
  let [look, watches]: [Look, boolean] = ["halves", false];
  const again = () => {
    show(root, look, watches, 1, !matchMedia("(prefers-reduced-motion: reduce)").matches);
    for (const button of document.querySelectorAll<HTMLButtonElement>(".choose button")) button.setAttribute("aria-pressed", String(button.dataset["look"] === look));
  };
  document.body.append(html(`<nav class="choose" aria-label="Looks">${Object.entries(LOOKS).map(([id, name]) => `<button type="button" data-look="${id}">${name}</button>`).join("")}</nav>`));
  document.body.classList.add("choosing");
  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const next = event.target.closest<HTMLElement>("[data-look]")?.dataset["look"];
    if (isLook(next)) look = next;
    else if (!watches && event.target.closest(".first, .now, .split, .stage")) watches = true;
    else if (watches && event.target.closest("[aria-label=Back]")) watches = false;
    else return;
    window.scrollTo(0, 0);
    again();
  });
  matchMedia("(min-width: 1000px)").addEventListener("change", again);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", again);
  new MutationObserver(again).observe(top, { attributeFilter: ["data-theme"] });
  again();
}
