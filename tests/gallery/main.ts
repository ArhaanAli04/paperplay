/**
 * A page for testing: every part doing everything it can, and every concept that we have, step by step.
 * Start it with  npm run gallery.  It isn't part of the app.
 */
/// <reference types="vite/client" />
import "../../app/src/App.css";
import "./gallery.css";
import { draw } from "../../player/draw/draw.ts";
import { toPage } from "../../player/draw/page.ts";
import { type Checked, readPlan, readRecord } from "../../player/formats/check.ts";
import { arrange } from "../../player/layout/arrange.ts";
import { MADE, type Made } from "../draw/made.ts";
import { everyPart } from "../draw/parts.ts";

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
const steps = new Map<string, string>();

function concept({ title, plan, shown }: Made): HTMLElement {
  const one = section(title);
  const arranged = arrange(plan, shown, size());
  if (!arranged.ok) {
    one.append(arranged.problems.join(" "));
    return one;
  }
  const [label, slider, told] = [document.createElement("label"), document.createElement("input"), document.createElement("output")];
  Object.assign(slider, { type: "range", min: "1", max: String(arranged.steps), value: steps.get(title) ?? "1" });
  slider.setAttribute("aria-label", `Step of ${title}`);
  label.append("Step", slider, told);
  let picture = toPage(draw(arranged.at(1), theme()));
  one.append(label, picture);
  const show = () => {
    steps.set(title, slider.value);
    told.textContent = `${slider.value} of ${arranged.steps}`;
    const next = toPage(draw(arranged.at(Number(slider.value)), theme()));
    picture.replaceWith(next);
    picture = next;
  };
  slider.addEventListener("input", show);
  show();
  return one;
}

function fillPage(): void {
  const heading = document.createElement("h1");
  heading.textContent = "Gallery";
  main.replaceChildren(heading, parts(), ...["route", "next-word", "birds"].map((id) => concept(known(id))), ...Object.values(MADE).map((make) => concept(make())));
}

for (const change of [phone, dark]) change.addEventListener("change", fillPage);
fillPage();
