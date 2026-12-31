/** Look 2, "Night": the method is on a stage in the dark, and it's the only light in the room. */
import { BACK, GO, PAPER, PAUSE } from "./icons.ts";
import { figure, html, paint, play, type Visual, VISUALS } from "./scene.ts";

const theme = (day: boolean) =>
  day ? paint("light", "#e9ece8", { ink: "#141a18", soft: "#56605b", parts: { waiting: "#7b8680", active: "#c93c06", seen: "#a4680a", result: "#0f3fd0", rejected: "#7b8680" } })
      : paint("dark", "#0b0d0e", { ink: "#f3f5f1", soft: "#98a19d", parts: { waiting: "#5f6966", active: "#ff8f52", seen: "#c79a45", result: "#9db8ff", rejected: "#5f6966" } });

const gradient = (name: string, ink: string) => `<radialGradient id="light-${name}"><stop stop-color="${ink}" stop-opacity="0.75"/><stop offset="0.3" stop-color="${ink}" stop-opacity="0.32"/><stop offset="0.62" stop-color="${ink}" stop-opacity="0.09"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></radialGradient>`;

/** Light that gets weaker towards its edge, for both meanings that shine. */
const lights = (day: boolean) => {
  const { parts } = theme(day);
  return `<svg width="0" height="0" class="lights" aria-hidden="true"><defs>${gradient("active", parts.active)}${gradient("result", parts.result)}</defs></svg>`;
};

export function home(root: HTMLElement, day: boolean): (() => void) | undefined {
  const rest: Visual[] = [VISUALS.birds, VISUALS.word, VISUALS.sorting];
  root.append(html(`
    <main class="night home done">
      ${lights(day)}<div class="room"></div>
      <div class="stage"></div>
      <header><b>PaperPlay</b></header>
      <a class="now"><h1>Shortest route</h1><span>Dijkstra, A*</span></a>
      <form><label><span class="caret"></span>Type a concept</label><button type="button" aria-label="Add a paper">${PAPER}</button><button type="button" aria-label="Go">${GO}</button></form>
      <nav>${rest.map(({ title }) => `<a><div></div><b>${title}</b></a>`).join("")}</nav>
    </main>`));
  const look = { theme: theme(day), light: day ? 0.5 : 0.9, margin: 30 };
  const hero = figure(VISUALS.route, 1, "phone", look);
  root.querySelector(".stage")?.append(hero.node);
  hero.show(hero.film.steps);
  rest.forEach((visual, i) => {
    const one = figure(visual, visual === VISUALS.birds ? 1 : 0, "phone", { ...look, margin: 6 });
    one.show(visual === VISUALS.sorting ? 9 : one.film.steps);
    root.querySelectorAll("nav div")[i]?.append(one.node);
  });
  return undefined;
}

export function watch(root: HTMLElement, day: boolean, moment: number, live: boolean): (() => void) | undefined {
  const visual = VISUALS.route;
  const both = [0, 1].map((i) => figure(visual, i, "phone", { theme: theme(day), light: day ? 0.5 : 0.9, margin: 26 }));
  root.append(html(`
    <main class="night watch">
      ${lights(day)}<div class="room"></div><div class="room found"></div>
      <header><button type="button" aria-label="Back">${BACK}</button><h1>${visual.title}</h1></header>
      <div class="pair">${both.map(() => `<section><div></div><p><b></b><strong></strong><span></span></p><em></em></section>`).join("")}</div>
      <footer><button type="button" class="play" aria-label="Pause">${PAUSE}</button><div class="line"><i></i></div></footer>
    </main>`));
  const main = root.querySelector("main");
  const line = root.querySelector<HTMLElement>(".line i");
  const tell = (now: number, steps: number) => {
    both.forEach((one, i) => {
      const { name, amount, sentence } = one.said(Math.floor(now));
      const [number = "", ...words] = amount.split(" ");
      const section = root.querySelectorAll("section")[i];
      for (const [selector, text] of [["b", name], ["strong", number], ["span", words.join(" ")], ["em", sentence]] as const) {
        const part = section?.querySelector(selector);
        if (part && part.textContent !== text) part.textContent = text;
      }
      section?.classList.toggle("done", now >= one.film.steps);
    });
    main?.classList.toggle("done", now >= Math.min(...both.map(({ film }) => film.steps)));
    if (line) line.style.width = `${((now - 1) / (steps - 1)) * 100}%`;
  };
  both.forEach((one, i) => {
    root.querySelectorAll("section > div")[i]?.append(one.node);
    one.show(moment);
  });
  tell(moment, Math.max(...both.map(({ film }) => film.steps)));
  return live ? play(both, moment, tell, { loop: true }) : undefined;
}
