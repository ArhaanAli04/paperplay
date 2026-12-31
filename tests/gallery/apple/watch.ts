/** The visual, in both looks. The movement of the example is left out here: this page is only about how it looks. */
import { type App, type Build, fly, html, part, partOf, type Screen, write } from "../night/app.ts";
import * as night from "../night/icons.ts";
import { drawn, savedAt } from "../night/look.ts";
import type { Figure, View, Visual } from "../night/scene.ts";
import { route } from "../night/town.ts";
import { Carry } from "../../../app/src/visual/carry.ts";
import { known } from "../concepts.ts";
import { grow, lift } from "./ghosts.ts";
import { CODE, EARLIER, HOLD, LATER, LEFT, PAGE, REPEAT, START } from "./icons.ts";
import { papers } from "./papers.ts";
import { less, pull, SOFT } from "./spring.ts";
import { apple, state } from "./state.ts";

const SPEEDS = [1, 2, 0.5];
const CODES: Record<string, string> = { route: "route", word: "next-word", birds: "birds" };
const wait = (seconds: number) => new Promise((done) => setTimeout(done, seconds * 1000));

/** Pulled down, the whole visual gets smaller and becomes a card again. */
const pulled = (down: number): Keyframe => ({ backgroundColor: `color-mix(in srgb, #1b1f22 ${Math.min(100, Math.max(0, down))}%, #0b0d0e)`, transform: down === 0 ? "none" : `translateY(${Math.max(-12, down * 0.42)}px) scale(${1 - Math.min(0.16, Math.max(0, down) / 2200)})`, clipPath: `inset(0px 0px 0px 0px round ${Math.min(40, Math.max(0, down) * 0.8)}px)` });

export const watch: Build = (app: App, go): Screen => {
  const asked = go.to === "watch" ? go : { visual: "route", ids: ["dijkstra", "a-star"], from: undefined };
  const mine = apple();
  const saved = savedAt(asked.visual);
  const visual: Visual = asked.visual === "route" ? route(asked.ids) : saved.visual;
  const count = visual.shown.length;
  const size = app.wide && count < 3 ? "laptop" : "phone";
  const make = (box?: View) => visual.shown.map((_, i) => drawn(visual, i, { size, margin: app.wide ? 20 : 10, among: !app.wide || count > 2, ...(box ? { box } : {}) }));
  // Every approach shows the same part of its room, so nobody wonders why one is larger
  const seen = make().map(({ box }) => box);
  const [left, top] = [Math.min(...seen.map(({ x }) => x)), Math.min(...seen.map(({ y }) => y))];
  const view = { x: left, y: top, width: Math.max(...seen.map(({ x, width }) => x + width)) - left, height: Math.max(...seen.map(({ y, height }) => y + height)) - top };
  const figures: Figure[] = make(view);
  const kept = CODES[asked.visual];
  const codes = kept ? known(kept).codes.slice(0, count) : [];
  const signs = mine ? { back: LEFT, paper: PAGE, before: EARLIER, next: LATER, play: START, pause: HOLD, again: REPEAT } : { back: night.BACK, paper: night.PAPER, before: night.BEFORE, next: night.NEXT, play: night.PLAY, pause: night.PAUSE, again: night.AGAIN };
  const glass = mine ? " glass" : "";
  const again = codes.length === count;

  app.sleep();
  app.tone("off");
  const line = `<div class="line"><input type="range" min="1" step="0.01" aria-label="Step" />${mine ? `<i class="track"><u></u></i><span class="n"></span><span class="of"></span>` : ""}</div>`;
  const three = `<button type="button" class="icon before" aria-label="One step back">${signs.before}</button><button type="button" class="play" aria-label="Pause">${signs.pause}</button><button type="button" class="icon next" aria-label="One step on">${signs.next}</button>`;
  const run = mine ? `<button type="button" class="run glass" aria-label="Run it again"${again ? "" : " hidden"}>${CODE}<span>Run<i> it again</i></span></button>` : `<button type="button" class="ring run"${again ? "" : " hidden"}>Run it again</button>`;
  app.root.append(html(`<main class="watch n${count}">
    <header><button type="button" class="icon back${glass}" aria-label="Back">${signs.back}</button><b>${saved.title}</b><button type="button" class="icon papers${glass}" aria-label="Papers">${signs.paper}</button></header>
    <div class="panels">${visual.shown.map(({ name }) => `<section><i class="light"></i><i class="light found"></i><div class="pic"></div><div class="say"><h2>${name}</h2><p><strong></strong><span></span></p><em></em></div></section>`).join("")}</div>
    <canvas class="grains" aria-hidden="true"></canvas>
    <footer>${line}<div class="keys"><button type="button" class="speed${glass}" aria-label="Speed">1×</button>${mine ? `<div class="trio glass">${three}</div>` : three}${run}</div></footer></main>`));
  const main = part(app.root, "main");
  const sections = [...app.root.querySelectorAll<HTMLElement>("section")];
  const pics = sections.map((section) => part(section, ".pic"));
  const slider = partOf(app.root, "input", HTMLInputElement);
  const track = part(app.root, ".line");
  const play = partOf(app.root, ".play", HTMLButtonElement);
  const most = Math.max(...figures.map(({ film }) => film.steps));
  let [moment, runs, speed, last] = [Math.min(most, state.moment ?? 1), state.moment === undefined || state.moment < most, 1, 0];
  const starts = asked.from ? 1 : 0.3;
  let sheet = false;
  let carrying = 0;

  const says = (i: number, amount: string, sentence: string, done: boolean) => {
    const section = sections[i];
    if (!section) return;
    const [number = "", ...words] = amount.split(" ");
    const strong = part(section, "strong");
    if (strong.textContent !== number) {
      strong.textContent = number;
      strong.style.setProperty("--long", String(Math.max(2, number.replace(".", "").length)));
    }
    write(part(section, "p span"), words.join(" "));
    write(part(section, "em"), sentence);
    section.classList.toggle("done", done);
  };
  const show = () => {
    figures.forEach((figure, i) => {
      figure.show(moment);
      if (carrying > 0) return;
      // The words change as soon as the parts begin to move
      const now = Math.ceil(moment - 0.2);
      const { amount, sentence } = figure.said(now);
      says(i, amount, sentence, now >= figure.film.steps);
    });
    slider.max = String(most);
    slider.value = String(moment);
    track.style.setProperty("--at", `${((moment - 1) / Math.max(1, most - 1)) * 100}%`);
    track.style.setProperty("--steps", String(Math.max(1, most - 1)));
    if (mine) {
      write(part(track, ".n"), String(Math.max(1, Math.ceil(moment - 0.2))));
      write(part(track, ".of"), String(most));
    }
    const over = moment >= most;
    main.classList.toggle("found", moment >= Math.min(...figures.map(({ film }) => film.steps)));
    const [label, picture] = runs && !over ? ["Pause", signs.pause] : over ? ["Again", signs.again] : ["Play", signs.play];
    if (play.getAttribute("aria-label") !== label) {
      play.setAttribute("aria-label", label);
      play.innerHTML = picture;
      if (mine && !less()) play.firstElementChild?.animate([{ transform: "scale(0.5)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 320, easing: SOFT });
    }
    state.moment = moment;
  };
  const toggle = () => {
    stop();
    if (moment >= most) [moment, runs] = [1, true];
    else runs = !runs;
    show();
  };
  const step = (by: number) => {
    stop();
    runs = false;
    moment = Math.max(1, Math.min(most, by > 0 ? Math.floor(moment) + 1 : Math.ceil(moment) - 1));
    show();
  };

  // ---------------------------------------------------------------- run it again: the pictures become their code, and come back
  let carry: Carry | undefined;
  const stop = () => {
    carrying = 0;
    carry?.end();
    carry = undefined;
  };
  const scene = (at: number) => ({ shapes: figures.map((figure) => figure.shapes(at)), cut: view });
  const rerun = async () => {
    stop();
    const mark = (carrying = Math.random() + 1);
    const gone = () => carrying !== mark;
    runs = false;
    if (!less()) {
      carry = new Carry(partOf(main, ".grains", HTMLCanvasElement), pics);
      carry.toCode(scene(moment), codes);
    }
    figures.forEach((_, i) => says(i, "0 steps recorded", "Runs the code.", false));
    await wait(1.1);
    for (let t = 0; t <= 10 && !gone(); t++) {
      figures.forEach((figure, i) => says(i, `${Math.round((figure.film.steps * t) / 10)} steps recorded`, "Runs the code.", false));
      await wait(0.07);
    }
    if (gone()) return;
    carry?.found(codes);
    figures.forEach((figure, i) => says(i, `${figure.film.steps} steps recorded`, "Done.", true));
    await wait(1);
    if (gone()) return;
    moment = 1;
    figures.forEach((figure) => figure.show(1));
    await carry?.toPicture(scene(1));
    if (gone()) return;
    stop();
    runs = true;
    show();
  };

  figures.forEach((figure, i) => pics[i]?.replaceChildren(figure.node));
  show();
  if (asked.from && mine && !app.stands) grow(main, asked.from);
  pics.forEach((pic, i) => {
    if (asked.from) fly(pic, (mine ? state.art : undefined) ?? asked.from, app, mine ? 0 : i * 70);
  });
  if (asked.from && !app.stands && !app.calm) for (const [i, section] of sections.entries()) part(section, ".say").animate([{ opacity: 0, transform: "translateY(24px)" }, { opacity: 1, transform: "none" }], { duration: 600, delay: (mine ? 260 : 550) + i * 90, easing: mine ? SOFT : "cubic-bezier(0.2, 0.8, 0.2, 1)", fill: "backwards" });

  const home = () => {
    const fall = mine && !app.stands ? lift(main) : undefined;
    app.go({ to: "home" });
    const card = app.root.querySelector(`.card[data-i="${state.card ?? 0}"]`)?.getBoundingClientRect();
    fall?.(card && card.bottom > 60 && card.top < innerHeight ? card : undefined);
  };
  play.addEventListener("click", toggle);
  part(app.root, ".before").addEventListener("click", () => step(-1));
  part(app.root, ".next").addEventListener("click", () => step(1));
  part(app.root, ".run").addEventListener("click", () => void rerun());
  slider.addEventListener("input", () => {
    stop();
    [runs, moment] = [false, Number(slider.value)];
    show();
  });
  slider.addEventListener("change", () => {
    moment = Math.round(moment);
    show();
  });
  const speedy = part(app.root, ".speed");
  speedy.addEventListener("click", () => {
    speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] ?? 1;
    speedy.textContent = `${speed === 0.5 ? "½" : speed}×`;
  });
  part(app.root, ".back").addEventListener("click", home);
  part(app.root, ".papers").addEventListener("click", () => {
    // The room behind the glass stands still, so the glass costs nothing
    if (mine) sheet = true;
    papers(main, visual, () => (sheet = false));
  });
  if (mine) {
    for (const from of [part(app.root, ".panels"), part(app.root, "header")]) pull({ what: main, from, look: pulled, gone: home, not: "button" });
  }

  const keys = (event: KeyboardEvent) => {
    if (event.target instanceof HTMLInputElement || app.root.querySelector("dialog")) return;
    if (event.key === " ") toggle();
    else if (event.key === "ArrowRight") step(1);
    else if (event.key === "ArrowLeft") step(-1);
    else if (event.key === "Escape") home();
    else return;
    event.preventDefault();
  };
  document.addEventListener("keydown", keys);
  return {
    tick: (time) => {
      const past = time - last;
      last = time;
      if (time < starts || !runs || sheet || moment >= most) return;
      const pace = (figures[0]?.film.step ?? 1000) / 1000;
      moment = Math.min(most, moment + (past / pace) * speed);
      show();
    },
    leave: () => {
      stop();
      document.removeEventListener("keydown", keys);
    },
  };
};
