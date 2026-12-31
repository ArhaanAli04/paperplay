/** The start page in Apple's way: large cards that play when they come to the middle, under a title that shrinks. */
import { type App, type Build, html, part, rect } from "../night/app.ts";
import { drawn, SAVED } from "../night/look.ts";
import { nobody, stepBack } from "./ghosts.ts";
import { LOOK, PAGE } from "./icons.ts";
import { state } from "./state.ts";

export const home: Build = (app: App) => {
  app.sleep();
  app.tone("off");
  state.moment = undefined;
  nobody();
  app.root.append(html(`<main class="home"><header class="bar"><b>PaperPlay</b></header>
    <div class="feed"><h1>PaperPlay</h1><ol>${SAVED.map(({ title, visual }, i) => `<li><button type="button" class="card" data-i="${i}"><i class="light"></i><i class="light found"></i><span class="art"></span><span class="about"><b>${title}</b><span>${visual.shown.map(({ name }) => name).join(", ")}</span></span></button></li>`).join("")}</ol></div>
    <form class="dock"><button type="button" class="type glass">${LOOK}<span>Type a concept</span></button><button type="button" class="paper glass" aria-label="Start from a paper">${PAGE}</button></form></main>`));
  const main = part(app.root, "main");
  const feed = part(app.root, ".feed");
  const cards = [...app.root.querySelectorAll<HTMLButtonElement>(".card")];
  const figures = SAVED.map((saved) => drawn(saved.visual, saved.which));
  /** How far each one is. They begin somewhere in the middle, where there's most to see. */
  const at = figures.map(({ film }) => Math.max(1, Math.ceil(film.steps * 0.6)));
  cards.forEach((card, i) => {
    const figure = figures[i];
    if (!figure) return;
    part(card, ".art").append(figure.node);
    figure.show(at[i] ?? 1);
    card.addEventListener("click", () => {
      [state.card, state.scroll, state.art] = [i, feed.scrollTop, rect(part(card, ".art"))];
      const from = rect(card);
      const saved = SAVED[i];
      if (!saved) return;
      if (!app.stands) stepBack(main);
      app.go({ to: "watch", visual: saved.id, ids: ["dijkstra", "a-star"], from });
    });
  });
  let [now, last, rest] = [-1, 0, 0];
  const choose = () => {
    const middle = feed.getBoundingClientRect().top + feed.clientHeight * 0.42;
    const offs = cards.map((card) => {
      const { top, height } = card.getBoundingClientRect();
      return Math.abs(top + height / 2 - middle);
    });
    turn(offs.indexOf(Math.min(...offs)));
  };
  const turn = (to: number) => {
    if (to === now) return;
    now = to;
    rest = 0;
    cards.forEach((card, i) => card.classList.toggle("on", i === to));
  };
  const scrolled = () => {
    main.classList.toggle("scrolled", feed.scrollTop > 46);
    if (!app.wide) choose();
  };
  feed.addEventListener("scroll", scrolled, { passive: true });
  if (app.wide) cards.forEach((card, i) => card.addEventListener("pointerenter", () => turn(i)));
  feed.scrollTop = state.scroll;
  if (app.wide) turn(state.card ?? 0);
  else choose();
  scrolled();
  for (const selector of [".type", ".paper"]) part(app.root, selector).addEventListener("click", () => app.go({ to: "working", from: 0, ids: ["dijkstra", "a-star"] }));
  return {
    tick: (time) => {
      const past = time - last;
      last = time;
      const figure = figures[now];
      if (!figure || app.calm) return;
      const { steps, step } = figure.film;
      let moment = at[now] ?? 1;
      if (moment >= steps) {
        rest += past;
        if (rest > 2.4) [moment, rest] = [1, 0];
      } else moment = Math.min(steps, moment + past / (step / 1000));
      at[now] = moment;
      figure.show(moment);
      cards[now]?.classList.toggle("done", moment >= steps - 0.2);
    },
  };
};
