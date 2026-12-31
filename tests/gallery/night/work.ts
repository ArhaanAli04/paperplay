/** The agents at work, and the stop at which you check what they chose. The papers, the code and the counts are made up here. */
import aStarCode from "../../known-concepts/route/a-star.js?raw";
import dijkstraCode from "../../known-concepts/route/dijkstra.js?raw";
import { type App, type Build, html, part, partOf, rect, write } from "./app.ts";
import { INK, smooth } from "../../../app/src/look/dust.ts";
import { failing, parts, READ, reading, type Rect, sheets, tested, testing, tokens, writing } from "./formations.ts";
import { ADD, CLOSE, GO, PICKED } from "./icons.ts";
import { drawn } from "./look.ts";
import { ENDS, route, WAYS } from "./town.ts";

interface Agent {
  name: string;
  seconds: number;
  unit: string;
  count: (time: number) => number;
  /** What it says, and from which second on. */
  says: [number, string][];
  begin: () => void;
}

const upTo = (most: number, from: number, long: number) => (time: number) => Math.round(most * Math.max(0, Math.min(1, (time - from) / long)));
/** Start, middle and end, at each of the two sizes. */
const looked = (time: number) => Math.max(0, Math.min(6, Math.floor((time - 0.6) / 0.72) + (time > 0.6 ? 1 : 0)));
const nameOf = (id: string) => WAYS.find((way) => way.id === id)?.name ?? "";

/** Papers side by side in the room, on the phone in two rows. */
function laid(room: Rect, wide: boolean): Rect[] {
  const rows = wide ? [[0, 1, 2, 3, 4]] : [[0, 1], [2, 3, 4]];
  const height = Math.min(wide ? 190 : 118, room.height / rows.length - 34);
  const width = height * 0.76;
  const gap = wide ? 46 : 28;
  const top = room.y + (room.height - rows.length * height - (rows.length - 1) * 42) / 2;
  return rows.flatMap((row, r) => row.map((_, i) => ({ x: room.x + room.width / 2 + (i - (row.length - 1) / 2) * (width + gap) - width / 2, y: top + r * (height + 42), width, height })));
}

export const working: Build = (app, go) => {
  const [start, ids] = go.to === "working" ? [go.from, go.ids] : [0, []];
  app.root.append(html(`<main class="working"><header><button type="button" class="icon back" aria-label="Stop">${CLOSE}</button><b>Shortest route</b></header><div class="stage"></div>
    <section aria-live="polite"><h1></h1><p class="count"><strong>0</strong><span></span></p><em></em></section>
    <footer><ol class="six"></ol><p>You can close this. It goes on without you.</p></footer></main>`));
  const place = part(app.root, ".stage");
  const room = () => rect(place);
  const visual = route(ids.length > 0 ? ids : ["dijkstra", "a-star"]);
  const last = drawn(visual, visual.shown.length - 1, { size: app.wide ? "laptop" : "phone", margin: 26 });
  const codes = (ids.length > 0 ? ids : ["dijkstra", "a-star"]).map((id) => tokens(id === "a-star" ? aStarCode : dijkstraCode));
  const lines = codes.reduce((sum, code) => sum + code.lines, 0);
  const shapes = last.shapes(1);
  const solid = shapes.filter(({ type }) => type !== "line").length;
  const second = nameOf(ids[1] ?? ids[0] ?? "a-star");

  /** First as a phone, then as a laptop. */
  const frame = (time: number): Rect => {
    const { x, y, width, height } = room();
    const high = Math.min(height - 16, app.wide ? 560 : 470);
    const phone = { width: high * 0.5, height: high };
    const laptop = { width: Math.min(width - 24, high * 1.5), height: Math.min(high, (Math.min(width - 24, high * 1.5)) / 1.55) };
    const t = smooth((time - 2.6) / 0.8);
    const [w, h] = [phone.width + (laptop.width - phone.width) * t, phone.height + (laptop.height - phone.height) * t];
    return { x: x + (width - w) / 2, y: y + (height - h) / 2, width: w, height: h };
  };
  const inner = (time: number): Rect => {
    const { x, y, width, height } = frame(time);
    const [open, all] = [smooth((time - 5) / 0.7), room()];
    const edge = 16;
    const within = { x: x + edge, y: y + edge, width: width - 2 * edge, height: height - 2 * edge };
    return { x: within.x + (all.x - within.x) * open, y: within.y + (all.y - within.y) * open, width: within.width + (all.width - within.width) * open, height: within.height + (all.height - within.height) * open };
  };
  const agents: Agent[] = [
    { name: "Finder", seconds: 7, unit: "papers read", count: upTo(READ, 0.7, 5.4), says: [[0, "Looks for every way to do it."], [1.7, `${WAYS[0]?.name}, 1959.`], [2.9, "A*, 1968."], [4, "From both ends, 1971."], [6, "Found five ways to do it."]], begin: () => app.form(reading(pad(room(), 14), 7), { during: 1.1, spread: 0.5, swing: 0.6 }) },
    { name: "Decider", seconds: 5, unit: "that differ most", count: (time) => (time < 1.6 ? 5 : 2), says: [[0, "Lays them side by side."], [1.6, "Both can run on the same town."]], begin: () => {
        app.form(sheets(() => laid(room(), app.wide), (which, time) => (which < 2 ? 1 : 1 - smooth((time - 1.6) / 0.5))), { during: 1, spread: 0.3 });
        app.dust.over = (pen, time) => {
          pen.textAlign = "center";
          pen.font = `700 ${app.wide ? 17 : 12.5}px ${getComputedStyle(document.body).fontFamily}`;
          laid(room(), app.wide).forEach(({ x, y, width, height }, i) => {
            pen.globalAlpha = smooth((time - 0.9) / 0.4) * (i < 2 ? 1 : 1 - 0.55 * smooth((time - 1.6) / 0.5));
            pen.fillStyle = `rgb(${INK.white.join(" ")})`;
            pen.fillText(WAYS[i]?.name ?? "", x + width / 2, y + height + (app.wide ? 30 : 21));
          });
          pen.globalAlpha = 1;
        };
      } },
    { name: "Builders", seconds: 7, unit: "lines of code", count: upTo(lines, 0.7, 5.6), says: [[0, "Write each way as real code."], [3.4, "Every step gets recorded."]], begin: () => app.form(writing(pad(room(), app.wide ? 40 : 8), codes.map((code) => code.tokens), 7), { during: 0.9, spread: 0.5 }) },
    { name: "Checker", seconds: 6.4, unit: "tests passed", count: (time) => tested(time, 6.4), says: [[0, "Runs the code on small towns."], [2.9, `${second} took a longer way once. Back to its Builder.`], [4.1, "Fixed. Goes on."], [5.7, "Every test passes."]], begin: () => app.form(testing(pad(room(), 10), 6.4), { during: 0.9, spread: 0.5 }) },
    { name: "Artist", seconds: 4.4, unit: "parts placed", count: upTo(solid + (last.shapes(1).length - solid), 0.5, 3), says: [[0, "Every dot is a place."], [1.8, "Every line is a road."]], begin: () => app.form(parts(shapes, last.box, room, { ink: () => "waiting" }), { during: 0.8, spread: 2.6, order: (i) => (i < solid ? (i / solid) * 0.35 : 0.35 + ((i - solid) / 500) * 0.65), swing: 0.5 }) },
    {
      name: "Reviewer",
      seconds: 6,
      unit: "of 6 views checked",
      count: looked,
      says: [[0, "Can you follow it on a phone?"], [2.8, "And on a laptop?"], [4.9, "It shows what the papers say."]],
      begin: () => {
        const stops = [1, Math.ceil(last.film.steps / 2), last.film.steps].map((n) => new Map(last.shapes(n).map((shape) => [shape.id, shape.colour])));
        app.form(parts(last.shapes(1), last.box, inner, { ink: (shape, time) => stops[time > 4.9 ? 2 : Math.max(0, looked(time) - 1) % 3]?.get(shape.id) ?? "waiting" }), { during: 0.9, spread: 0.1, swing: 0 });
        app.dust.over = (pen, time) => {
          const { x, y, width, height } = frame(time);
          pen.globalAlpha = smooth(time / 0.6) * (1 - smooth((time - 4.9) / 0.5));
          pen.strokeStyle = `rgb(${INK.white.join(" ")})`;
          pen.lineWidth = 2;
          pen.beginPath();
          pen.roundRect(x, y, width, height, time < 2.6 ? 30 : 30 - 16 * smooth((time - 2.6) / 0.8));
          pen.stroke();
          const wide = smooth((time - 2.9) / 0.6);
          pen.beginPath();
          if (wide > 0) {
            pen.moveTo(x + width / 2 - (width / 2 + 22) * wide, y + height + 9);
            pen.lineTo(x + width / 2 + (width / 2 + 22) * wide, y + height + 9);
          }
          pen.stroke();
          pen.globalAlpha = 1;
        };
      },
    },
  ];

  const six = part(app.root, ".six");
  six.innerHTML = agents.map(({ name }, i) => `<li><button type="button" data-i="${i}" aria-label="${name}"><i><u></u></i><span>${name}</span></button></li>`).join("");
  const bars = [...six.querySelectorAll<HTMLElement>("u")];
  const [title, number, unit, says] = [part(app.root, "h1"), part(app.root, "strong"), part(app.root, ".count span"), part(app.root, "em")];
  let [now, began] = [-1, 0];
  const turn = (to: number, time: number) => {
    [now, began] = [to, time];
    const agent = agents[now];
    if (!agent) return;
    write(title, agent.name);
    write(unit, agent.unit);
    [...six.children].forEach((one, i) => one.classList.toggle("on", i === now));
    app.tone("search", app.wide ? 64 : 50, app.wide ? 45 : 34);
    agent.begin();
  };
  let clock = 0;
  six.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("button") : null;
    if (button) turn(Number(button.dataset["i"]), clock);
  });
  part(app.root, ".back").addEventListener("click", () => app.go({ to: "home" }));
  return {
    tick: (time) => {
      clock = time;
      if (now < 0) turn(start, time);
      const past = time - began;
      const agent = agents[now];
      if (!agent) return;
      write(number, String(agent.count(past)));
      write(says, agent.says.findLast(([from]) => past >= from)?.[1] ?? "");
      bars.forEach((bar, i) => (bar.style.transform = `scaleX(${i < now ? 1 : i > now ? 0 : Math.min(1, past / agent.seconds)})`));
      if (agent.name === "Checker") part(app.root, "main").classList.toggle("wrong", failing(past, agent.seconds));
      if (agent.name === "Reviewer" && past > 4.9) app.tone("found", app.wide ? 64 : 50, app.wide ? 45 : 34);
      if (past < agent.seconds || app.stands) {
        // A picture can be taken at any second, also after the first agent
        if (!(app.stands && past >= agent.seconds && now !== 1 && now !== 5)) return;
      }
      if (now === 1) app.go({ to: "check", ids: ["dijkstra", "a-star"] });
      else if (now === 5) app.go({ to: "watch", visual: "route", ids: ids.length > 0 ? ids : ["dijkstra", "a-star"], from: room() });
      else turn(now + 1, time);
    },
  };
};
const pad = ({ x, y, width, height }: Rect, by: number): Rect => ({ x: x + by, y: y + by, width: width - 2 * by, height: height - 2 * by });

export const check: Build = (app, go) => {
  const picked = new Set(go.to === "check" ? go.ids : []);
  app.tone("low", app.wide ? 70 : 50, 30);
  app.root.append(html(`<main class="check"><header><button type="button" class="icon back" aria-label="Stop">${CLOSE}</button><b>Shortest route</b></header>
    <ul>${WAYS.map(({ id, name, line, paper }) => `<li><button type="button" class="pick" data-id="${id}" aria-pressed="${picked.has(id)}"><i class="sheet"></i><span class="text"><b>${name}</b><span>${line}</span><small>${paper.authors}, ${paper.year}</small></span><u>${ADD}${PICKED}</u></button></li>`).join("")}</ul>
    <div class="foot"><p class="big"><strong></strong><span>of ${WAYS.length} ways</span></p><p>All of them get the same town, with 14 places.</p><button type="button" class="solid"></button></div></main>`));
  const buttons = [...app.root.querySelectorAll<HTMLButtonElement>(".pick")];
  const places = buttons.map((button) => part(button, ".sheet"));
  const main = partOf(app.root, ".solid", HTMLButtonElement);
  const lit: number[] = WAYS.map(({ id }) => (picked.has(id) ? 1 : 0));
  const tell = () => {
    main.disabled = picked.size === 0;
    write(part(app.root, ".big strong"), String(picked.size));
    main.innerHTML = `<span>${picked.size === 0 ? "Pick one" : picked.size === 1 ? "Show this one" : `Compare ${["", "", "two", "three", "four"][picked.size]}`}</span>${GO}`;
    for (const button of buttons) {
      const on = picked.has(button.dataset["id"] ?? "");
      button.setAttribute("aria-pressed", String(on));
      button.disabled = !on && picked.size === 4;
    }
  };
  app.form(sheets(() => places.map(rect), (which) => lit[which] ?? 0), { during: 0.9, spread: 0.25 });
  for (const button of buttons) button.addEventListener("click", () => {
    const id = button.dataset["id"] ?? "";
    if (!picked.delete(id)) picked.add(id);
    tell();
  });
  main.addEventListener("click", () => app.go({ to: "working", from: 2, ids: WAYS.filter(({ id }) => picked.has(id)).map(({ id }) => id) }));
  part(app.root, ".back").addEventListener("click", () => app.go({ to: "home" }));
  tell();
  return {
    tick: () => WAYS.forEach(({ id }, i) => {
      const now = lit[i] ?? 0;
      lit[i] = now + ((picked.has(id) ? 1 : 0) - now) * (app.stands ? 1 : 0.16);
    }),
  };
};
export const START = ENDS;
export type { App };
