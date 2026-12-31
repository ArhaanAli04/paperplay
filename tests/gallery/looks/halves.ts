/** Look 3, "Two sides": one approach on white, the other on black. The line between them is the time. */
import { BACK, GO, PAPER, PAUSE } from "./icons.ts";
import { calm, figure, html, paint, play, type Visual, VISUALS } from "./scene.ts";

const WHITE = paint("light", "#ffffff", { ink: "#000000", soft: "#5c5c5c", parts: { waiting: "#8a8a8a", active: "#e8420a", seen: "#b8780c", result: "#1546f0", rejected: "#8a8a8a" } });
const BLACK = paint("dark", "#000000", { ink: "#ffffff", soft: "#a6a6a6", parts: { waiting: "#7a7a7a", active: "#ff7a3d", seen: "#d29a35", result: "#7d9dff", rejected: "#7a7a7a" } });
const side = (i: number) => (i % 2 ? BLACK : WHITE);

export function home(root: HTMLElement, wide: boolean): (() => void) | undefined {
  const rest: [Visual, number][] = [[VISUALS.birds, 1], [VISUALS.word, 0], [VISUALS.sorting, 0], [VISUALS.leader, 0]];
  root.append(html(`
    <main class="halves home">
      <form><b>PaperPlay</b><label><span class="caret"></span>Type a concept</label><button type="button" aria-label="Add a paper">${PAPER}</button><button type="button" class="go" aria-label="Go">${GO}</button></form>
      <a class="split"><div class="white"></div><div class="black"></div><h2>Shortest route</h2></a>
      ${rest.map(([{ title }], i) => `<a class="tile t${i}"><div></div><h2>${title}</h2></a>`).join("")}
    </main>`));
  const pair = [0, 1].map((i) => figure(VISUALS.route, i, "phone", { theme: side(i), margin: 12 }));
  pair.forEach((one, i) => {
    one.show(5);
    root.querySelector(`.split > :nth-child(${i + 1})`)?.append(one.node);
  });
  const dark = wide ? [1, 0, 1, 0] : [1, 0, 0, 1];
  rest.forEach(([visual, which], i) => {
    const one = figure(visual, which, "phone", { theme: side(dark[i] ?? 0), margin: 10 });
    one.show(visual === VISUALS.sorting ? 9 : visual === VISUALS.leader ? 24 : one.film.steps);
    const tile = root.querySelector(`.t${i}`);
    tile?.classList.add(dark[i] ? "black" : "white");
    tile?.querySelector("div")?.append(one.node);
  });
  return calm() ? undefined : play(pair, 5, () => undefined, { loop: true, slow: 1.4 });
}

export function watch(root: HTMLElement, wide: boolean, moment: number, live: boolean): (() => void) | undefined {
  const visual = VISUALS.route;
  const both = [0, 1].map((i) => figure(visual, i, wide ? "laptop" : "phone", { theme: side(i), margin: 12 }));
  root.append(html(`
    <main class="halves watch">
      ${both.map((_, i) => `<section class="${i ? "black" : "white"}"><h2></h2><div></div><strong></strong><p><span></span><em></em></p></section>`).join("")}
      <h1>${visual.title}</h1>
      <button type="button" class="back" aria-label="Back">${BACK}</button>
      <div class="time"><i></i><button type="button" aria-label="Pause">${PAUSE}</button></div>
    </main>`));
  const time = root.querySelector<HTMLElement>(".time");
  const tell = (now: number, steps: number) => {
    both.forEach((one, i) => {
      const { name, amount, sentence } = one.said(Math.floor(now));
      const [number = "", ...words] = amount.split(" ");
      const section = root.querySelectorAll("section")[i];
      for (const [selector, text] of [["h2", name], ["strong", number], ["span", words.join(" ")], ["em", sentence]] as const) {
        const part = section?.querySelector(selector);
        if (part && part.textContent !== text) part.textContent = text;
      }
    });
    time?.style.setProperty("--done", String((now - 1) / (steps - 1)));
  };
  both.forEach((one, i) => {
    root.querySelectorAll("section > div")[i]?.append(one.node);
    one.show(moment);
  });
  tell(moment, Math.max(...both.map(({ film }) => film.steps)));
  return live ? play(both, moment, tell, { loop: true }) : undefined;
}
