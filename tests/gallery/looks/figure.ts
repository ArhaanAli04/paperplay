/** Look 1, "Figure": the page of a paper whose figures move. A marker pen shows where you are. */
import { BACK, GO, PAPER, PAUSE } from "./icons.ts";
import { calm, figure, type Figure, html, paint, play, type Visual, VISUALS } from "./scene.ts";

const theme = (dark: boolean) =>
  dark ? paint("dark", "#121312", { ink: "#f4f4ef", soft: "#a5a8a0", parts: { waiting: "#7d817a", active: "#ff8a4c", seen: "#d3a13f", result: "#8fabff", rejected: "#7d817a" } })
       : paint("light", "#ffffff", { ink: "#101110", soft: "#5d605a", parts: { waiting: "#8b8f87", active: "#d9420b", seen: "#b7770d", result: "#1546d8", rejected: "#8b8f87" } });

const place = (root: Element, selector: string, one: Figure) => root.querySelector(selector)?.append(one.node);

export function home(root: HTMLElement, dark: boolean): (() => void) | undefined {
  const look = { theme: theme(dark), margin: 8 };
  const rest: Visual[] = [VISUALS.word, VISUALS.birds, VISUALS.sorting, VISUALS.leader];
  root.append(html(`
    <main class="paper home">
      <header><b>PaperPlay</b></header>
      <form><label><span class="caret"></span>Type a concept</label><button type="button" class="add" aria-label="Add a paper">${PAPER}</button><button type="button" class="go" aria-label="Go">${GO}</button></form>
      <figure class="first"><div class="pair"><div></div><div></div></div><figcaption><mark>Shortest route</mark><span>Dijkstra, A*</span></figcaption></figure>
      <section>${rest.map(({ title, shown }, i) => `<figure class="n${i}"><div></div><figcaption><b>${title}</b><span>${shown.map(({ name }) => name).slice(0, 2).join(", ")}</span></figcaption></figure>`).join("")}</section>
    </main>`));
  const pair = [0, 1].map((i) => figure(VISUALS.route, i, "phone", look));
  pair.forEach((one, i) => place(root, `.pair > :nth-child(${i + 1})`, one));
  rest.forEach((visual, i) => {
    const one = figure(visual, visual === VISUALS.birds ? 1 : 0, "phone", look);
    one.show(visual === VISUALS.sorting ? 9 : visual === VISUALS.leader ? 24 : one.film.steps);
    place(root, `.n${i} > div`, one);
  });
  pair.forEach((one) => one.show(5));
  return calm() ? undefined : play(pair, 5, () => undefined, { loop: true, slow: 1.4 });
}

export function watch(root: HTMLElement, wide: boolean, dark: boolean, moment: number, live: boolean): (() => void) | undefined {
  const visual = VISUALS.route;
  const both = [0, 1].map((i) => figure(visual, i, wide ? "laptop" : "phone", { theme: theme(dark), margin: 10 }));
  const steps = Math.max(...both.map(({ film }) => film.steps));
  root.append(html(`
    <main class="paper watch">
      <header><button type="button" class="back" aria-label="Back">${BACK}</button><h1>${visual.title}</h1><p>${visual.question}</p></header>
      <div class="pair">${both.map(() => `<figure><div></div><figcaption><b></b><strong></strong><span></span><p><mark></mark></p></figcaption></figure>`).join("")}</div>
      <footer><button type="button" class="play" aria-label="Pause">${PAUSE}</button><div class="ruler"><i></i>${Array.from({ length: steps }, () => "<u></u>").join("")}</div>
      <ol>${visual.papers.map(({ authors, year, title }) => `<li>${authors.split(",")[0]}. <em>${title}.</em> ${year}</li>`).join("")}</ol></footer>
    </main>`));
  const marker = root.querySelector<HTMLElement>(".ruler i");
  const tell = (now: number) => {
    both.forEach((one, i) => {
      const { name, amount, sentence } = one.said(Math.floor(now));
      const caption = root.querySelectorAll("figcaption")[i];
      const [number = "", ...words] = amount.split(" ");
      for (const [selector, text] of [["b", name], ["strong", number], ["span", words.join(" ")], ["mark", sentence]] as const) {
        const part = caption?.querySelector(selector);
        if (part && part.textContent !== text) part.textContent = text;
      }
    });
    if (marker) marker.style.width = `${((now - 1) / (steps - 1)) * 100}%`;
  };
  both.forEach((one, i) => {
    root.querySelectorAll("figure > div")[i]?.append(one.node);
    one.show(moment);
  });
  tell(moment);
  return live ? play(both, moment, tell, { loop: true }) : undefined;
}
