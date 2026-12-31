/** The visual itself, with one to four approaches. The same screen lets you move the example. */
import { type App, type Build, fly, html, part, partOf, rect, type Screen, write } from "./app.ts";
import { AGAIN, BACK, BEFORE, NEXT, PAPER, PAUSE, PLAY } from "./icons.ts";
import { drawn, savedAt } from "./look.ts";
import type { Figure, View, Visual } from "./scene.ts";
import { ENDS, PLACES, route } from "./town.ts";

const SPEEDS = [1, 2, 0.5];

export const watch: Build = (app, go): Screen => {
  const asked = go.to === "watch" ? go : { visual: "route", ids: ["dijkstra", "a-star"], from: undefined, yours: false };
  const isRoute = asked.visual === "route";
  let ends: { from: string; to: string } = ENDS;
  const saved = savedAt(asked.visual);
  let visual: Visual = isRoute ? route(asked.ids) : saved.visual;
  const count = visual.shown.length;
  const size = app.wide && count < 3 ? "laptop" : "phone";
  let view: View | undefined;
  const all = (): Figure[] => {
    const made = visual.shown.map((_, i) => drawn(visual, i, { size, margin: app.wide ? 20 : 10, among: !app.wide || count > 2, ...(view ? { box: view } : {}) }));
    if (isRoute) view ??= made[0]?.box;
    return made;
  };
  let figures = all();
  app.sleep();
  app.tone("off");
  app.root.append(html(`<main class="watch n${count}">
    <header><button type="button" class="icon back" aria-label="Back">${BACK}</button><b>${saved.title}</b><button type="button" class="icon papers" aria-label="Papers">${PAPER}</button></header>
    <div class="panels">${visual.shown.map(({ name }) => `<section><i class="light"></i><i class="light found"></i><div class="pic"></div><div class="say"><h2>${name}</h2><p><strong></strong><span></span></p><em></em>${count === 1 ? `<button type="button" class="ring compare">Compare</button>` : ""}</div></section>`).join("")}</div>
    <footer><div class="line"><input type="range" min="1" step="0.01" aria-label="Step" /></div>
      <div class="keys"><button type="button" class="speed" aria-label="Speed">1×</button><button type="button" class="icon before" aria-label="One step back">${BEFORE}</button><button type="button" class="play" aria-label="Pause">${PAUSE}</button><button type="button" class="icon next" aria-label="One step on">${NEXT}</button><button type="button" class="ring try"${isRoute ? "" : " hidden"}>Try yours</button></div>
      <div class="move"><p>Drag ${ends.from} or ${ends.to}</p><button type="button" class="ring done">Back</button><button type="button" class="solid run">${PLAY}<span>Play it</span></button></div></footer></main>`));
  const main = part(app.root, "main");
  const sections = [...app.root.querySelectorAll<HTMLElement>("section")];
  const pics = sections.map((section) => part(section, ".pic"));
  const slider = partOf(app.root, "input", HTMLInputElement);
  const play = partOf(app.root, ".play", HTMLButtonElement);
  const most = () => Math.max(...figures.map(({ film }) => film.steps));
  let [moment, runs, speed, last, wait] = [1, true, 1, 0, asked.from ? 1 : 0.3];

  const show = () => {
    figures.forEach((figure, i) => {
      const section = sections[i];
      if (!section) return;
      figure.show(moment);
      // The words change as soon as the parts begin to move
      const now = Math.ceil(moment - 0.2);
      const { amount, sentence } = figure.said(now);
      const [number = "", ...words] = amount.split(" ");
      const strong = part(section, "strong");
      if (strong.textContent !== number) {
        strong.textContent = number;
        strong.style.setProperty("--long", String(Math.max(2, number.replace(".", "").length)));
        if (main.classList.contains("yours") && !app.calm) strong.animate([{ transform: "scale(1.08)" }, { transform: "none" }], { duration: 260, easing: "ease-out" });
      }
      write(part(section, "p span"), words.join(" "));
      write(part(section, "em"), sentence);
      section.classList.toggle("done", now >= figure.film.steps);
    });
    slider.max = String(most());
    slider.value = String(moment);
    slider.style.setProperty("--at", `${((moment - 1) / Math.max(1, most() - 1)) * 100}%`);
    slider.style.setProperty("--steps", String(Math.max(1, most() - 1)));
    const over = moment >= most();
    main.classList.toggle("over", over);
    main.classList.toggle("found", moment >= Math.min(...figures.map(({ film }) => film.steps)));
    const [label, picture] = runs && !over ? ["Pause", PAUSE] : over ? ["Again", AGAIN] : ["Play", PLAY];
    if (play.getAttribute("aria-label") !== label) {
      play.setAttribute("aria-label", label);
      play.innerHTML = picture;
    }
  };
  const put = () => figures.forEach((figure, i) => pics[i]?.replaceChildren(figure.node));
  const toggle = () => {
    if (moment >= most()) [moment, runs] = [1, true];
    else runs = !runs;
    show();
  };
  const step = (by: number) => {
    runs = false;
    moment = Math.max(1, Math.min(most(), by > 0 ? Math.floor(moment) + 1 : Math.ceil(moment) - 1));
    show();
  };
  put();
  show();
  pics.forEach((pic, i) => {
    if (asked.from) fly(pic, asked.from, app, i * 70);
  });
  for (const [i, section] of sections.entries()) if (!app.stands && !app.calm) part(section, ".say").animate([{ opacity: 0, transform: "translateY(24px)" }, { opacity: 1, transform: "none" }], { duration: 600, delay: (asked.from ? 550 : 60) + i * 110, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", fill: "backwards" });

  play.addEventListener("click", toggle);
  part(app.root, ".before").addEventListener("click", () => step(-1));
  part(app.root, ".next").addEventListener("click", () => step(1));
  slider.addEventListener("input", () => {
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
  part(app.root, ".back").addEventListener("click", () => app.go({ to: "home" }));
  app.root.querySelector(".compare")?.addEventListener("click", () => app.go(isRoute ? { to: "check", ids: ["dijkstra", "a-star"] } : { to: "working", from: 0, ids: ["dijkstra", "a-star"] }));
  part(app.root, ".papers").addEventListener("click", () => papers(main, visual));

  // ---------------------------------------------------------------- your own example
  const yours = (on: boolean) => {
    main.classList.toggle("yours", on);
    [runs, moment] = [false, most()];
    handles(on);
    show();
  };
  const handles = (on: boolean) => {
    for (const { node } of figures) {
      node.querySelectorAll(".handle").forEach((old) => old.remove());
      if (!on) continue;
      for (const name of [ends.from, ends.to]) {
        const shape = figures[0]?.shapes(1).find(({ id }) => id === `place-${name}`);
        if (!shape || !("r" in shape)) continue;
        const ring = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        for (const [key, value] of Object.entries({ class: "handle", cx: shape.x, cy: shape.y, r: shape.r * 2.5 })) ring.setAttribute(key, String(value));
        node.append(ring);
      }
    }
  };
  let held: "from" | "to" | undefined;
  const nearest = (event: PointerEvent, pic: HTMLElement) => {
    const svg = pic.querySelector("svg");
    const there = svg?.getScreenCTM()?.inverse();
    if (!there) return undefined;
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(there);
    const dots = (figures[0]?.shapes(1) ?? []).flatMap((shape) => ("r" in shape ? [{ name: shape.id.replace("place-", ""), far: Math.hypot(shape.x - x, shape.y - y) }] : []));
    return dots.toSorted((a, b) => a.far - b.far)[0];
  };
  for (const pic of pics) {
    pic.addEventListener("pointerdown", (event) => {
      const near = main.classList.contains("yours") ? nearest(event, pic) : undefined;
      if (!near || (near.name !== ends.from && near.name !== ends.to)) return;
      held = near.name === ends.from ? "from" : "to";
      pic.setPointerCapture(event.pointerId);
      main.classList.add("moved");
    });
    pic.addEventListener("pointermove", (event) => {
      const near = held ? nearest(event, pic) : undefined;
      if (!held || !near || near.name === ends.from || near.name === ends.to) return;
      ends = held === "from" ? { from: near.name, to: ends.to } : { from: ends.from, to: near.name };
      visual = route(asked.ids, ends.from, ends.to);
      figures = all();
      put();
      moment = most();
      handles(true);
      show();
    });
    for (const end of ["pointerup", "pointercancel"] as const) pic.addEventListener(end, () => (held = undefined));
  }
  part(app.root, ".try").addEventListener("click", () => yours(true));
  part(app.root, ".done").addEventListener("click", () => yours(false));
  part(app.root, ".run").addEventListener("click", () => {
    yours(false);
    [moment, runs] = [1, true];
  });
  if (asked.yours) yours(true);

  const keys = (event: KeyboardEvent) => {
    if (event.target instanceof HTMLInputElement || app.root.querySelector("dialog")) return;
    if (event.key === " ") toggle();
    else if (event.key === "ArrowRight") step(1);
    else if (event.key === "ArrowLeft") step(-1);
    else return;
    event.preventDefault();
  };
  document.addEventListener("keydown", keys);
  return {
    tick: (time) => {
      const past = time - last;
      last = time;
      if (time < wait || !runs || moment >= most()) return;
      const pace = (figures[0]?.film.step ?? 1000) / 1000;
      moment = Math.min(most(), moment + (past / pace) * speed);
      show();
    },
    leave: () => document.removeEventListener("keydown", keys),
  };
};

/** Each paper by its year, because that's what differs most. */
function papers(main: HTMLElement, visual: Visual): void {
  const names = visual.shown.map(({ name }) => name);
  main.append(html(`<dialog class="sheetup" autofocus><button type="button" class="shut" aria-label="Close"></button><ol>${(visual.papers.length > 0 ? visual.papers : [{ year: "By hand", authors: "Made for this design", title: "The app will show its paper here." }]).map(({ year, authors, title }, i) => `<li><strong>${year}</strong><div><b>${names[i] ?? ""}</b><p>${title}</p><small>${authors}</small></div></li>`).join("")}</ol></dialog>`));
  const sheet = partOf(main, "dialog", HTMLDialogElement);
  sheet.showModal();
  sheet.addEventListener("click", (event) => {
    if (event.target === sheet || (event.target instanceof Element && event.target.closest(".shut"))) sheet.close();
  });
  sheet.addEventListener("close", () => sheet.remove());
}
export type { App };
export { PLACES, rect };
