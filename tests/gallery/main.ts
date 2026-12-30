/**
 * A page for testing: every part doing everything it can, and every concept that we have, as a film.
 * Start it with  npm run gallery.  It isn't part of the app.
 */
/// <reference types="vite/client" />
import "../../app/src/App.css";
import "./gallery.css";
import { draw } from "../../player/draw/draw.ts";
import { toPage } from "../../player/draw/page.ts";
import { type Checked, readPlan, readRecord } from "../../player/formats/check.ts";
import { arrange } from "../../player/layout/arrange.ts";
import { SPEEDS } from "../../player/play/clock.ts";
import { Player } from "../../player/play/player.ts";
import { flock } from "../draw/flock.ts";
import { MADE, type Made } from "../draw/made.ts";
import { everyPart } from "../draw/parts.ts";
import { compare } from "./compare.ts";

const files = import.meta.glob<string>("../known-concepts/*/*.json", { query: "?raw", import: "default", eager: true });

function good<T>(checked: Checked<T>): T {
  if (!checked.ok) throw new Error(checked.problems.join(" "));
  return checked.value;
}

function known(id: string): Made {
  const file = (name: string) => files[`../known-concepts/${id}/${name}.json`] ?? "";
  const about: { title: string; approaches: { id: string; name: string }[] } = JSON.parse(file("about"));
  const shown = about.approaches.map(({ id: approach, name }) => ({ name, record: good(readRecord(file(`${approach}.record`))) }));
  return { title: about.title, plan: good(readPlan(file("plan"))), shown };
}

const phone = matchMedia("(max-width: 700px)");
const less = matchMedia("(prefers-reduced-motion: reduce)");
const dark = matchMedia("(prefers-color-scheme: dark)");
const size = () => (phone.matches ? "phone" : "laptop");
const theme = () => (dark.matches ? "dark" : "light");
const main = document.querySelector("main") ?? document.body;

function section(title: string): HTMLElement {
  const [one, heading] = [document.createElement("section"), document.createElement("h2")];
  heading.textContent = title;
  one.append(heading);
  return one;
}

function parts(): HTMLElement {
  const one = section("Every part in every meaning");
  for (const half of ["small", "large"] as const) one.append(toPage(draw(everyPart(size(), half), theme())));
  return one;
}

/** The step of each concept, so that turning the phone doesn't start it again. */
const steps = new Map<string, number>();
let playing: Player[] = [];

function button(text: string, pressed: () => void): HTMLButtonElement {
  const one = document.createElement("button");
  one.type = "button";
  one.textContent = text;
  one.addEventListener("click", pressed);
  return one;
}

function concept({ title, plan, shown }: Made): HTMLElement {
  const one = section(title);
  const arranged = arrange(plan, shown, size());
  if (!arranged.ok) {
    one.append(arranged.problems.join(" "));
    return one;
  }
  const [bar, label, slider, told, speed] = [document.createElement("div"), document.createElement("label"), document.createElement("input"), document.createElement("output"), document.createElement("select")];
  Object.assign(slider, { type: "range", min: "1", max: String(arranged.steps), value: "1" });
  slider.setAttribute("aria-label", `Step of ${title}`);
  speed.setAttribute("aria-label", `Speed of ${title}`);
  speed.append(...SPEEDS.map((value) => new Option(`${value}×`, String(value), value === 1, value === 1)));
  const start = button("Play", () => (player.playing ? player.pause() : player.play()));
  const saved = steps.get(title) ?? 1;
  const player = new Player(arranged, {
    theme: theme(),
    still: less.matches,
    changed: (now) => {
      steps.set(title, now.step);
      slider.value = String(now.step);
      told.textContent = `${now.step} of ${now.steps}`;
      start.textContent = now.playing ? "Pause" : "Play";
    },
  });
  player.go(saved);
  playing.push(player);
  slider.addEventListener("input", () => player.go(Number(slider.value)));
  speed.addEventListener("change", () => player.pace(Number(speed.value)));
  label.append("Step", slider, told);
  bar.className = "controls";
  bar.append(start, button("Back", () => player.back()), button("Forward", () => player.forward()), button("Restart", () => player.restart()), speed);
  one.append(label, bar, player.element);
  return one;
}

function fillPage(): void {
  const heading = document.createElement("h1");
  heading.textContent = "Gallery";
  for (const player of playing) player.end();
  playing = [];
  main.replaceChildren(heading, parts(), ...["route", "next-word", "birds"].map((id) => concept(known(id))), ...Object.values(MADE).map((make) => concept(make())), concept(flock(known("birds").plan, 150)));
}

for (const change of [phone, dark, less]) change.addEventListener("change", fillPage);
fillPage();
window.compare = compare;
