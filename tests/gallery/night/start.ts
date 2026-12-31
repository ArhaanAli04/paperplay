/** The screens before the agents work: login, a first start, home, typing, and "nothing to draw". */
import { type App, type Build, html, part, partOf, rect, write } from "./app.ts";
import { INK, smooth } from "../../../app/src/look/dust.ts";
import { fallen, letters, loose, parts, type Rect } from "./formations.ts";
import { ADD, BACK, GO, PAPER, PLAY } from "./icons.ts";
import { drawn, SAVED } from "./look.ts";
import type { Figure } from "./scene.ts";

const whole = (): Rect => ({ x: 0, y: 0, width: innerWidth, height: innerHeight });
const press = (app: App, selector: string, then: () => void) => part(app.root, selector).addEventListener("click", then);

export const login: Build = (app) => {
  app.tone("low", 50, 34);
  app.root.append(html(`<main class="login">
    <h1><span>Paper</span><span>Play</span></h1>
    <div class="foot"><p>See how any idea works.</p><button type="button" class="solid">Continue with Google</button><button type="button" class="plain">Look around first</button></div></main>`));
  const name = part(app.root, "h1");
  app.form(loose(whole()), { during: 0 });
  let act = 0;
  press(app, ".solid", () => app.go({ to: "first" }));
  press(app, ".plain", () => app.go({ to: "home" }));
  return {
    tick: (time) => {
      if (act === 0 && time > 0.7) {
        act = 1;
        app.form(letters(name, INK.white, 0.5), { during: 1.5, spread: 0.7, swing: 0.5 });
      }
      if (act === 1 && time > 3.2) {
        act = 2;
        app.form(loose(whole()), { during: 2.6, spread: 1.4, swing: 0.3 });
      }
      name.style.opacity = String(smooth((time - 2.7) / 0.7));
    },
  };
};

/** The stage of home and of a first start: the dust becomes a picture, and then the picture plays. */
class Stage {
  private figure: Figure | undefined;
  private since = 0;
  private gone = false;
  private time = 0;
  private readonly app: App;
  private readonly place: HTMLElement;
  constructor(app: App, place: HTMLElement) {
    [this.app, this.place] = [app, place];
  }
  show(figure: Figure, at?: number): void {
    this.figure = figure;
    this.since = this.time;
    this.gone = false;
    this.place.replaceChildren(figure.node);
    this.place.style.opacity = "0";
    this.app.form(parts(figure.shapes(at ?? 1), figure.box, () => rect(this.place)), { during: 0.8, spread: 0.3, swing: 0.25 });
    figure.show(at ?? 1);
  }
  tick(time: number, plays = true): void {
    this.time = time;
    const { figure } = this;
    if (!figure) return;
    const past = time - this.since - 1.05;
    this.place.style.opacity = String(smooth(past / 0.35 + 1));
    // Once the picture is there, the dust in its form goes
    if (past > 0 && !this.gone) {
      this.gone = true;
      this.app.form(parts(figure.shapes(1), figure.box, () => rect(this.place), { hidden: 1 }), { during: 0.3, spread: 0, swing: 0 });
    }
    if (!plays) return;
    const [steps, step] = [figure.film.steps, figure.film.step / 1000];
    const round = (steps - 1) * step + 3;
    if (past > 0 && !this.app.calm) figure.show(Math.min(steps, 1 + (past % round) / step));
    else if (this.app.calm) figure.show(steps);
  }
}

const dock = (ghost = "Type a concept") => `<form class="dock"><button type="button" class="type" aria-label="Type a concept"><span>${ghost}</span></button><button type="button" class="paper" aria-label="Start from a paper">${PAPER}</button></form>`;

const DREAMS: [string, string][] = [["how maps find a way", "route"], ["why birds fly as one", "birds"], ["how a list gets sorted", "sorting"], ["who leads the group", "leader"]];

export const first: Build = (app) => {
  app.tone("found", app.wide ? 70 : 50, app.wide ? 46 : 34);
  app.root.append(html(`<main class="first"><div class="stage"></div><div class="ask"><p>Type any idea. Watch how it works.</p><h1 aria-label="For example"><span></span><i class="caret"></i></h1></div>${dock()}</main>`));
  const stage = new Stage(app, part(app.root, ".stage"));
  const words = part(app.root, "h1 span");
  press(app, ".type", () => app.go({ to: "typing" }));
  press(app, ".ask", () => app.go({ to: "typing" }));
  let now = -1;
  const EACH = 7;
  return {
    tick: (time) => {
      const nth = Math.floor(time / EACH);
      const [text, id] = DREAMS[nth % DREAMS.length] ?? ["", ""];
      if (nth !== now) {
        now = nth;
        const saved = SAVED.find((one) => one.id === id);
        if (saved) stage.show(drawn(saved.visual, saved.which));
      }
      const t = time % EACH;
      write(words, text.slice(0, Math.floor(Math.min(t * 16, Math.max(0, (EACH - t) * 40)))));
      stage.tick(time);
    },
  };
};

export const home: Build = (app) => {
  app.tone("found", app.wide ? 66 : 50, app.wide ? 44 : 28);
  app.root.append(html(`<main class="home"><header><b>PaperPlay</b></header><div class="stage"></div>
    <ol class="names">${SAVED.map(({ title, visual }, i) => `<li><button type="button" data-i="${i}"><b>${title}</b><span>${PLAY}${visual.shown.map(({ name }) => name).join(", ")}</span></button></li>`).join("")}</ol>${dock()}</main>`));
  const place = part(app.root, ".stage");
  const stage = new Stage(app, place);
  const list = part(app.root, ".names");
  const names = [...list.querySelectorAll("li")];
  let [now, wanted, since, clock] = [-1, 0, -1, 0];
  /** The name at the top of the list is the one that plays. */
  const look = () => {
    const top = list.getBoundingClientRect().top;
    const offs = names.map((name) => Math.abs(name.getBoundingClientRect().top - top));
    const next = offs.indexOf(Math.min(...offs));
    if (next !== wanted) [wanted, since] = [next, clock];
    names.forEach((name, i) => name.classList.toggle("on", i === next));
  };
  if (app.wide) names.forEach((name, i) => name.addEventListener("pointerenter", () => {
    [wanted, since] = [i, clock];
    names.forEach((one, k) => one.classList.toggle("on", i === k));
  }));
  else list.addEventListener("scroll", look, { passive: true });
  names[0]?.classList.add("on");
  list.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("button") : null;
    const saved = SAVED[Number(button?.dataset["i"])];
    if (saved) app.go({ to: "watch", visual: saved.id, ids: ["dijkstra", "a-star"], ...(Number(button?.dataset["i"]) === now ? { from: rect(place) } : {}) });
  });
  press(app, ".type", () => app.go({ to: "typing" }));
  press(app, ".paper", () => app.go({ to: "working", from: 0, ids: ["dijkstra", "a-star"] }));
  return {
    tick: (time) => {
      clock = time;
      if (wanted !== now && (now === -1 || time - since > 0.18)) {
        now = wanted;
        const saved = SAVED[now];
        if (saved) stage.show(drawn(saved.visual, saved.which));
      }
      stage.tick(time);
    },
  };
};

const TRY = ["The way out of a maze", "How a blockchain agrees", "Sharing a cake fairly"];

export const typing: Build = (app) => {
  let [much, last, hits] = [0, 0, 0];
  app.root.append(html(`<main class="typing"><header><button type="button" class="icon back" aria-label="Back">${BACK}</button></header>
    <form><div class="grow"><textarea rows="1" aria-label="Your concept" placeholder="Type a concept" enterkeyhint="go" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="90"></textarea><p aria-hidden="true"></p></div>
    <div class="row"><button type="button" class="ring paper">${ADD}<span>Paper</span></button><button type="submit" class="solid go" aria-label="Go" disabled>${GO}</button></div></form>
    <ul>${TRY.map((text) => `<li><button type="button">${text}</button></li>`).join("")}</ul></main>`));
  const [box, twin, go, tips] = [partOf(app.root, "textarea", HTMLTextAreaElement), part(app.root, ".grow p"), partOf(app.root, ".go", HTMLButtonElement), part(app.root, "ul")];
  const middle = () => {
    const at = rect(twin);
    return { much, x: at.x + Math.min(at.width, 40 + box.value.length * 9), y: at.y + at.height / 2 };
  };
  app.tone("low", 40, 30);
  app.form(loose(whole(), middle), { during: 1, spread: 0.3 });
  const changed = () => {
    twin.textContent = `${box.value || box.placeholder}\u200b`;
    go.disabled = box.value.trim() === "";
    hits++;
    app.tone(box.value.trim() === "" ? "low" : "search", 40, 30);
    const own = SAVED.filter(({ title }) => box.value.trim().length > 1 && title.toLowerCase().includes(box.value.trim().toLowerCase()));
    tips.innerHTML = (box.value ? own.map(({ title, id }) => `<li><button type="button" data-id="${id}">${PLAY}${title}</button></li>`) : TRY.map((text) => `<li><button type="button">${text}</button></li>`)).join("");
  };
  const start = () => {
    const text = box.value.trim();
    if (text === "") return;
    box.blur();
    app.form(letters(twin, INK.white, 0.6), { during: 0 });
    app.dust.tick(performance.now() / 1000);
    if (/syndrome|feeling|love|meaning/i.test(text)) app.go({ to: "cannot" });
    else app.go({ to: "working", from: 0, ids: ["dijkstra", "a-star"] });
  };
  changed();
  box.addEventListener("input", changed);
  box.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    start();
  });
  part(app.root, "form").addEventListener("submit", (event) => {
    event.preventDefault();
    start();
  });
  press(app, ".back", () => app.go({ to: "home" }));
  press(app, ".paper", () => app.go({ to: "working", from: 0, ids: ["dijkstra", "a-star"] }));
  tips.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("button") : null;
    if (!button) return;
    if (button.dataset["id"]) {
      app.go({ to: "watch", visual: button.dataset["id"], ids: ["dijkstra", "a-star"] });
      return;
    }
    box.value = button.textContent;
    changed();
    box.focus();
  });
  if (app.stands) {
    box.value = "Shortest route";
    changed();
  } else box.focus({ preventScroll: true });
  return {
    tick: (time) => {
      if (hits > 0) [much, hits] = [Math.min(1.6, much + hits * 0.5), 0];
      much *= Math.exp(-(time - last) * 1.6);
      last = time;
      if (box.value) much = Math.max(much, 0.45);
    },
  };
};

export const cannot: Build = (app) => {
  app.tone("off");
  app.root.append(html(`<main class="cannot"><header><button type="button" class="icon back" aria-label="Back">${BACK}</button><b>Imposter syndrome</b></header><div class="floor"></div>
    <div class="foot"><h1>Can’t draw this</h1><p>The papers describe a feeling, not steps.</p><button type="button" class="near"><span>Close to it</span><b>How a belief changes</b>${GO}</button></div></main>`));
  const floor = part(app.root, ".floor");
  if (app.stands) app.form(loose(whole()), { during: 0 });
  let falls = false;
  press(app, ".back", () => app.go({ to: "typing" }));
  press(app, ".near", () => app.go({ to: "working", from: 0, ids: ["dijkstra", "a-star"] }));
  return {
    tick: (time) => {
      if (falls || time < 0.3) return;
      falls = true;
      app.form(fallen(rect(floor)), { during: 0.5, spread: 0.2, swing: 0 });
    },
  };
};
